import "server-only";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api";
import { MAX_EXPORT_ROWS } from "@/lib/csv";
import type { Pagination } from "@/lib/pagination";
import { accountClient } from "@/lib/cloudflare/account";
import { CloudflareError, type CloudflareClient } from "@/lib/cloudflare/client";

/**
 * Reads (and for enquiries, updates) the customer data a published site keeps in its own D1
 * database: orders for shops, enquiries for services sites. The database id comes from the
 * project's own hosting row, so one tenant can never reach another's data. All SQL uses bound
 * parameters. The site's schema can be changed by the AI, so failures are reported plainly.
 */
export type SiteDb = Pick<CloudflareClient, "d1Query">;

async function databaseFor(projectId: string): Promise<string | null> {
  const h = await prisma.projectHosting.findUnique({ where: { projectId }, select: { d1DatabaseId: true } });
  return h?.d1DatabaseId ?? null;
}

async function query<Row>(cf: SiteDb, db: string, sql: string, params: unknown[], what: string): Promise<Row[]> {
  try {
    return await cf.d1Query<Row>(db, sql, params);
  } catch (e) {
    console.error(`[site-data] ${what} failed`, e instanceof Error ? e.message : e);
    if (e instanceof CloudflareError && e.status === 400) {
      throw new ApiError("SERVICE_UNAVAILABLE", `Your site's ${what} couldn't be read. If the AI changed how ${what} are stored, ask it to keep the original columns, then publish again.`);
    }
    throw new ApiError("SERVICE_UNAVAILABLE", `Your ${what} couldn't be loaded right now. Please try again in a minute.`);
  }
}

// ---------------- Orders (shops) ----------------

export type OrderRow = {
  reference: string;
  status: string;
  customerName: string;
  totalKobo: number;
  paidKobo: number | null;
  itemCount: number;
  createdAt: string;
};

const ORDER_LIST_COLUMNS = `o.reference AS reference, o.status AS status, o.customer_name AS customerName, o.total_kobo AS totalKobo,
  o.paid_kobo AS paidKobo, (SELECT COALESCE(SUM(i.quantity), 0) FROM order_items i WHERE i.order_id = o.id) AS itemCount, o.created_at AS createdAt`;

export async function listOrders(projectId: string, p: Pagination & { status?: string }, cf: SiteDb = accountClient()) {
  const db = await databaseFor(projectId);
  if (!db) return { published: false as const, rows: [] as OrderRow[], total: 0 };
  const status = p.status ?? null;
  const [rows, count] = await Promise.all([
    query<OrderRow>(cf, db, `SELECT ${ORDER_LIST_COLUMNS} FROM orders o WHERE (?1 IS NULL OR o.status = ?1) ORDER BY o.created_at DESC LIMIT ?2 OFFSET ?3`, [status, p.pageSize, (p.page - 1) * p.pageSize], "orders"),
    query<{ total: number }>(cf, db, "SELECT COUNT(*) AS total FROM orders WHERE (?1 IS NULL OR status = ?1)", [status], "orders"),
  ]);
  return { published: true as const, rows, total: count[0]?.total ?? 0 };
}

export type OrderDetail = OrderRow & {
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  note: string | null;
  subtotalKobo: number;
  deliveryKobo: number;
  paidAt: string | null;
  statusReason: string | null;
  paystackTransactionId: string | null;
  items: { productName: string; unitPriceKobo: number; quantity: number; lineTotalKobo: number }[];
};

export async function getOrder(projectId: string, reference: string, cf: SiteDb = accountClient()): Promise<OrderDetail> {
  const db = await databaseFor(projectId);
  if (!db) throw new ApiError("NOT_FOUND", "Order not found.");
  const [order] = await query<OrderDetail & { id: string }>(
    cf,
    db,
    `SELECT o.id AS id, ${ORDER_LIST_COLUMNS}, o.customer_phone AS customerPhone, o.customer_email AS customerEmail, o.delivery_address AS deliveryAddress,
      o.note AS note, o.subtotal_kobo AS subtotalKobo, o.delivery_kobo AS deliveryKobo, o.paid_at AS paidAt, o.status_reason AS statusReason,
      o.paystack_transaction_id AS paystackTransactionId
     FROM orders o WHERE o.reference = ?1`,
    [reference],
    "orders",
  );
  if (!order) throw new ApiError("NOT_FOUND", "Order not found.");
  const items = await query<OrderDetail["items"][number]>(
    cf,
    db,
    "SELECT product_name AS productName, unit_price_kobo AS unitPriceKobo, quantity, line_total_kobo AS lineTotalKobo FROM order_items WHERE order_id = ?1 ORDER BY rowid",
    [order.id],
    "orders",
  );
  const { id: _id, ...rest } = order;
  void _id;
  return { ...rest, items };
}

export async function exportOrders(projectId: string, status: string | undefined, cf: SiteDb = accountClient()) {
  const db = await databaseFor(projectId);
  if (!db) return [];
  return query<OrderRow & { customerPhone: string; customerEmail: string; deliveryAddress: string; note: string | null; paidAt: string | null }>(
    cf,
    db,
    `SELECT ${ORDER_LIST_COLUMNS}, o.customer_phone AS customerPhone, o.customer_email AS customerEmail, o.delivery_address AS deliveryAddress,
      o.note AS note, o.paid_at AS paidAt
     FROM orders o WHERE (?1 IS NULL OR o.status = ?1) ORDER BY o.created_at DESC LIMIT ?2`,
    [status ?? null, MAX_EXPORT_ROWS],
    "orders",
  );
}

// ---------------- Enquiries (services) ----------------

export type EnquiryRow = {
  reference: string;
  status: string;
  name: string;
  serviceName: string | null;
  preferredDate: string | null;
  timeOfDay: string | null;
  createdAt: string;
};

const ENQUIRY_LIST_COLUMNS = `reference, status, name, service_name AS serviceName, preferred_date AS preferredDate, time_of_day AS timeOfDay, created_at AS createdAt`;
// The sender's IP hash is spam control only and is never read here.
const ENQUIRY_DETAIL_COLUMNS = `${ENQUIRY_LIST_COLUMNS}, phone, email, message, consent_at AS consentAt, updated_at AS updatedAt`;

export type EnquiryDetail = EnquiryRow & { phone: string; email: string | null; message: string | null; consentAt: string; updatedAt: string };

export async function listEnquiries(projectId: string, p: Pagination & { status?: string }, cf: SiteDb = accountClient()) {
  const db = await databaseFor(projectId);
  if (!db) return { published: false as const, rows: [] as EnquiryRow[], total: 0 };
  const status = p.status ?? null;
  const [rows, count] = await Promise.all([
    query<EnquiryRow>(cf, db, `SELECT ${ENQUIRY_LIST_COLUMNS} FROM enquiries WHERE (?1 IS NULL OR status = ?1) ORDER BY created_at DESC LIMIT ?2 OFFSET ?3`, [status, p.pageSize, (p.page - 1) * p.pageSize], "enquiries"),
    query<{ total: number }>(cf, db, "SELECT COUNT(*) AS total FROM enquiries WHERE (?1 IS NULL OR status = ?1)", [status], "enquiries"),
  ]);
  return { published: true as const, rows, total: count[0]?.total ?? 0 };
}

export async function getEnquiry(projectId: string, reference: string, cf: SiteDb = accountClient()): Promise<EnquiryDetail> {
  const db = await databaseFor(projectId);
  if (!db) throw new ApiError("NOT_FOUND", "Enquiry not found.");
  const [row] = await query<EnquiryDetail>(cf, db, `SELECT ${ENQUIRY_DETAIL_COLUMNS} FROM enquiries WHERE reference = ?1`, [reference], "enquiries");
  if (!row) throw new ApiError("NOT_FOUND", "Enquiry not found.");
  return row;
}

/** Sets an enquiry's status and returns the status it had before (for the audit log). */
export async function setEnquiryStatus(projectId: string, reference: string, status: string, cf: SiteDb = accountClient()): Promise<{ before: string; after: string }> {
  const current = await getEnquiry(projectId, reference, cf);
  const db = (await databaseFor(projectId))!;
  await query(cf, db, "UPDATE enquiries SET status = ?2, updated_at = ?3 WHERE reference = ?1", [reference, status, new Date().toISOString()], "enquiries");
  return { before: current.status, after: status };
}

export async function exportEnquiries(projectId: string, status: string | undefined, cf: SiteDb = accountClient()) {
  const db = await databaseFor(projectId);
  if (!db) return [];
  return query<EnquiryDetail>(cf, db, `SELECT ${ENQUIRY_DETAIL_COLUMNS} FROM enquiries WHERE (?1 IS NULL OR status = ?1) ORDER BY created_at DESC LIMIT ?2`, [status ?? null, MAX_EXPORT_ROWS], "enquiries");
}

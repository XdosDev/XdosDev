/**
 * Orders and enquiries routes against a real (local, throwaway) PostgreSQL database.
 * Runs only when TEST_DATABASE_URL is set. The published site's D1 database is stood in for by
 * Node's built-in SQLite running the templates' real migrations, so the SQL is checked against
 * the actual site schema; nothing leaves this machine.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SessionUser } from "@/lib/session";

const TEST_DB = process.env.TEST_DATABASE_URL;
let currentUser: SessionUser | null = null;
vi.mock("@/lib/session", () => ({ getSessionUser: async () => currentUser }));

/** One SQLite database per D1 id; d1Query runs the SQL with bound parameters like D1 does. */
const sites = new Map<string, DatabaseSync>();
const d1Calls: { db: string; sql: string; params: unknown[] }[] = [];
let failNext: Error | null = null;
vi.mock("@/lib/cloudflare/account", () => ({
  cloudflareConfigured: () => true,
  accountClient: () => ({
    d1Query: async (db: string, sql: string, params: unknown[] = []) => {
      d1Calls.push({ db, sql, params });
      if (failNext) {
        const e = failNext;
        failNext = null;
        throw e;
      }
      const s = sites.get(db);
      if (!s) throw new Error(`no such database ${db}`);
      const stmt = s.prepare(sql);
      return /^\s*(SELECT|WITH)/i.test(sql) ? stmt.all(...(params as never[])) : (stmt.run(...(params as never[])), []);
    },
  }),
}));

function siteDb(template: "shop" | "services") {
  const db = new DatabaseSync(":memory:");
  const dir = path.resolve(__dirname, `../../templates/${template}/migrations`);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(path.join(dir, f), "utf8"));
  return db;
}

describe.skipIf(!TEST_DB)("orders and enquiries (database)", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let orders: typeof import("@/app/api/projects/[id]/orders/route");
  let order: typeof import("@/app/api/projects/[id]/orders/[reference]/route");
  let ordersExport: typeof import("@/app/api/projects/[id]/orders/export/route");
  let enquiries: typeof import("@/app/api/projects/[id]/enquiries/route");
  let enquiry: typeof import("@/app/api/projects/[id]/enquiries/[reference]/route");
  let enquiriesExport: typeof import("@/app/api/projects/[id]/enquiries/export/route");
  let CloudflareError: typeof import("@/lib/cloudflare/client").CloudflareError;
  let owner: SessionUser;
  let other: SessionUser;
  let shop: { id: string };
  let services: { id: string };
  let shopDb: DatabaseSync;
  let servicesDb: DatabaseSync;

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: TEST_DB, AUTH_SECRET: "test-secret-test-secret-test-secret-123", APP_ENV: "local" });
    ({ prisma } = await import("@/lib/db"));
    orders = await import("@/app/api/projects/[id]/orders/route");
    order = await import("@/app/api/projects/[id]/orders/[reference]/route");
    ordersExport = await import("@/app/api/projects/[id]/orders/export/route");
    enquiries = await import("@/app/api/projects/[id]/enquiries/route");
    enquiry = await import("@/app/api/projects/[id]/enquiries/[reference]/route");
    enquiriesExport = await import("@/app/api/projects/[id]/enquiries/export/route");
    ({ CloudflareError } = await import("@/lib/cloudflare/client"));
  });

  const mkUser = async (): Promise<SessionUser> =>
    prisma.user.create({ data: { phone: `+23484${Math.floor(10_000_000 + Math.random() * 89_999_999)}` }, select: { id: true, phone: true, name: true, role: true } });

  async function publishedProject(template: "SHOP" | "SERVICES", db: DatabaseSync) {
    const p = await prisma.project.create({ data: { ownerId: owner.id, name: "Test", slug: `s-${randomUUID().slice(0, 12)}`, template }, select: { id: true } });
    const d1 = `d1-${randomUUID()}`;
    sites.set(d1, db);
    await prisma.projectHosting.create({ data: { projectId: p.id, resourceName: `xdos-${randomUUID().slice(0, 12)}`, d1DatabaseId: d1 } });
    return p;
  }

  beforeEach(async () => {
    owner = await mkUser();
    other = await mkUser();
    currentUser = owner;
    d1Calls.length = 0;
    shopDb = siteDb("shop");
    servicesDb = siteDb("services");
    shopDb.exec(`
      INSERT INTO orders (id, reference, status, customer_name, customer_phone, customer_email, delivery_address, subtotal_kobo, delivery_kobo, total_kobo, paid_kobo, created_at)
      VALUES ('o1', 'ord_AAAAAAAAAAAAAAAAAAAA', 'paid', 'Ada Obi', '+2348030000001', 'ada@example.com', '1 Allen Ave, Ikeja', 30000, 150000, 180000, 182742, '2026-12-05T03:00:00Z'),
             ('o2', 'ord_BBBBBBBBBBBBBBBBBBBB', 'needs_review', 'Bola Ade', '+2348030000002', 'bola@example.com', '2 Broad St', 10000, 150000, 160000, 100000, '2026-12-05T04:00:00Z'),
             ('o3', 'ord_CCCCCCCCCCCCCCCCCCCC', 'pending', '=HYPERLINK("x")', '+2348030000003', 'c@example.com', '3 Road', 10000, 0, 10000, NULL, '2026-12-05T05:00:00Z');
      INSERT INTO order_items (id, order_id, product_id, product_name, unit_price_kobo, quantity, line_total_kobo)
      VALUES ('i1', 'o1', 'p1', 'Test tote bag', 10000, 3, 30000), ('i2', 'o2', 'p1', 'Test tote bag', 10000, 1, 10000);
    `);
    servicesDb.exec(`
      INSERT INTO enquiries (id, reference, service_name, name, phone, email, preferred_date, time_of_day, message, status, consent_at, ip_hash, created_at)
      VALUES ('e1', 'ENQ-ABCDEFGH', 'Consultation', 'Chika N', '+2348030000009', NULL, '2026-12-10', 'morning', 'Back pain', 'new', '2026-12-05T06:00:00Z', 'hash-secret', '2026-12-05T06:00:00Z');
    `);
    shop = await publishedProject("SHOP", shopDb);
    services = await publishedProject("SERVICES", servicesDb);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  const headers = { host: "localhost:3000", origin: "http://localhost:3000", "x-forwarded-for": "10.0.0.4" };
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
  const refCtx = (id: string, reference: string) => ({ params: Promise.resolve({ id, reference }) });
  const u = (id: string, s: string) => `http://localhost:3000/api/projects/${id}${s}`;

  it("lists the shop's orders newest first, paginated and filtered", async () => {
    const res = await orders.GET(new Request(u(shop.id, "/orders?page=1&pageSize=2")), ctx(shop.id));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.map((o: { reference: string }) => o.reference)).toEqual(["ord_CCCCCCCCCCCCCCCCCCCC", "ord_BBBBBBBBBBBBBBBBBBBB"]);
    expect(body.meta).toMatchObject({ total: 3, totalPages: 2, published: true });
    expect(body.data[1]).toMatchObject({ status: "needs_review", customerName: "Bola Ade", totalKobo: 160000, itemCount: 1 });
    // The list carries no contact details.
    expect(body.data[0]).not.toHaveProperty("customerPhone");

    const paid = await (await orders.GET(new Request(u(shop.id, "/orders?status=paid")), ctx(shop.id))).json();
    expect(paid.data).toHaveLength(1);
    expect(paid.meta.total).toBe(1);
    expect((await orders.GET(new Request(u(shop.id, "/orders?status=shipped")), ctx(shop.id))).status).toBe(400);
  });

  it("shows one order with items and contact details, and audits the view", async () => {
    const res = await order.GET(new Request(u(shop.id, "/orders/ord_AAAAAAAAAAAAAAAAAAAA"), { headers }), refCtx(shop.id, "ord_AAAAAAAAAAAAAAAAAAAA"));
    const { data } = await res.json();
    expect(data).toMatchObject({ customerPhone: "+2348030000001", deliveryAddress: "1 Allen Ave, Ikeja", paidKobo: 182742, items: [{ productName: "Test tote bag", quantity: 3, lineTotalKobo: 30000 }] });
    expect(data).not.toHaveProperty("id");
    expect(await prisma.auditLog.count({ where: { action: "order.view", entityId: shop.id, actorId: owner.id, ip: "10.0.0.4" } })).toBe(1);
    expect((await order.GET(new Request(u(shop.id, "/orders/ord_ZZZZZZZZZZZZZZZZZZZZ")), refCtx(shop.id, "ord_ZZZZZZZZZZZZZZZZZZZZ"))).status).toBe(404);
    // A malformed reference never reaches the database.
    const before = d1Calls.length;
    expect((await order.GET(new Request(u(shop.id, "/orders/x' OR 1=1")), refCtx(shop.id, "x' OR 1=1"))).status).toBe(400);
    expect(d1Calls.length).toBe(before);
  });

  it("exports orders as CSV (formula-safe), audited", async () => {
    const res = await ordersExport.GET(new Request(u(shop.id, "/orders/export"), { headers }), ctx(shop.id));
    const csv = await res.text();
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(csv.split("\n")[0]).toContain("Reference");
    expect(csv).toContain("1827.42");
    // The customer name "=HYPERLINK(...)" is neutralised with a leading quote.
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(await prisma.auditLog.count({ where: { action: "order.export", entityId: shop.id } })).toBe(1);
  });

  it("keeps each tenant to their own site and template", async () => {
    currentUser = other;
    expect((await orders.GET(new Request(u(shop.id, "/orders")), ctx(shop.id))).status).toBe(404);
    expect((await ordersExport.GET(new Request(u(shop.id, "/orders/export")), ctx(shop.id))).status).toBe(404);
    currentUser = null;
    expect((await orders.GET(new Request(u(shop.id, "/orders")), ctx(shop.id))).status).toBe(401);
    currentUser = owner;
    expect((await orders.GET(new Request(u(services.id, "/orders")), ctx(services.id))).status).toBe(404);
    expect((await enquiries.GET(new Request(u(shop.id, "/enquiries")), ctx(shop.id))).status).toBe(404);
    // Only the project's own database is queried.
    await orders.GET(new Request(u(shop.id, "/orders")), ctx(shop.id));
    const hosting = await prisma.projectHosting.findUniqueOrThrow({ where: { projectId: shop.id } });
    expect(new Set(d1Calls.map((c) => c.db))).toEqual(new Set([hosting.d1DatabaseId]));
  });

  it("says when the site isn't published", async () => {
    const draft = await prisma.project.create({ data: { ownerId: owner.id, name: "Draft", slug: `d-${randomUUID().slice(0, 12)}`, template: "SHOP" }, select: { id: true } });
    const body = await (await orders.GET(new Request(u(draft.id, "/orders")), ctx(draft.id))).json();
    expect(body.data).toEqual([]);
    expect(body.meta).toMatchObject({ published: false, total: 0 });
  });

  it("explains a schema the AI changed instead of failing silently", async () => {
    failNext = new CloudflareError("Cloudflare POST … failed — 7500: no such column", 400, [7500]);
    const res = await orders.GET(new Request(u(shop.id, "/orders")), ctx(shop.id));
    expect(res.status).toBe(503);
    expect((await res.json()).error.message).toMatch(/couldn't be read/);
  });

  it("lists enquiries, shows one without the IP hash, and updates its status (audited, same-origin)", async () => {
    const list = await (await enquiries.GET(new Request(u(services.id, "/enquiries")), ctx(services.id))).json();
    expect(list.data).toEqual([expect.objectContaining({ reference: "ENQ-ABCDEFGH", name: "Chika N", status: "new", timeOfDay: "morning" })]);

    const one = await (await enquiry.GET(new Request(u(services.id, "/enquiries/ENQ-ABCDEFGH"), { headers }), refCtx(services.id, "ENQ-ABCDEFGH"))).json();
    expect(one.data).toMatchObject({ phone: "+2348030000009", message: "Back pain" });
    expect(JSON.stringify(one.data)).not.toContain("hash-secret");

    const patch = (body: unknown, h: Record<string, string> = headers) =>
      enquiry.PATCH(new Request(u(services.id, "/enquiries/ENQ-ABCDEFGH"), { method: "PATCH", headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(body) }), refCtx(services.id, "ENQ-ABCDEFGH"));
    expect((await patch({ status: "contacted" }, { ...headers, origin: "https://evil.example" })).status).toBe(403);
    expect((await patch({ status: "deleted" })).status).toBe(400);
    const ok = await patch({ status: "contacted" });
    expect((await ok.json()).data).toEqual({ reference: "ENQ-ABCDEFGH", status: "contacted" });
    expect(servicesDb.prepare("SELECT status FROM enquiries WHERE reference = 'ENQ-ABCDEFGH'").get()).toEqual({ status: "contacted" });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "enquiry.status_update", entityId: services.id } });
    expect(log.metadata).toMatchObject({ reference: "ENQ-ABCDEFGH", before: "new", after: "contacted" });

    const csv = await (await enquiriesExport.GET(new Request(u(services.id, "/enquiries/export"), { headers }), ctx(services.id))).text();
    expect(csv).toContain("ENQ-ABCDEFGH");
    expect(csv).not.toContain("hash-secret");
  });
});

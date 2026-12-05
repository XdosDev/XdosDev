import type { CartLineInput } from "@shared/checkout";
import type { CartQuote, OrderStatus, OrderSummary } from "@shared/api-types";
import type { PaystackTransaction } from "./paystack";
import { paysOrderInFull } from "./payment-check";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** "ord_" + 20 random base62 characters (~119 bits). */
export function newOrderReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(40));
  let out = "";
  for (const b of bytes) {
    if (b >= 248) continue; // 248 = 62 * 4: drop values that would bias the modulo
    out += ALPHABET[b % 62];
    if (out.length === 20) break;
  }
  return out.length === 20 ? `ord_${out}` : newOrderReference();
}

type PriceRow = { id: string; slug: string; name: string; price_kobo: number; image_url: string | null; in_stock: number };

/** Prices the cart from the products table. The browser's prices are never used. */
export async function quoteCart(db: D1Database, items: CartLineInput[], deliveryFeeKobo: number): Promise<CartQuote> {
  const placeholders = items.map((_, i) => `?${i + 1}`).join(", ");
  const { results } = await db
    .prepare(`SELECT id, slug, name, price_kobo, image_url, in_stock FROM products WHERE id IN (${placeholders})`)
    .bind(...items.map((i) => i.productId))
    .all<PriceRow>();
  const byId = new Map(results.map((r) => [r.id, r]));

  const quote: CartQuote = { lines: [], unavailable: [], subtotalKobo: 0, deliveryKobo: 0, totalKobo: 0 };
  for (const item of items) {
    const p = byId.get(item.productId);
    if (!p) {
      quote.unavailable.push({ productId: item.productId, reason: "not_found" });
      continue;
    }
    if (p.in_stock !== 1) {
      quote.unavailable.push({ productId: item.productId, reason: "sold_out" });
      continue;
    }
    const lineTotalKobo = p.price_kobo * item.quantity;
    quote.lines.push({
      productId: p.id,
      slug: p.slug,
      name: p.name,
      imageUrl: p.image_url,
      unitPriceKobo: p.price_kobo,
      quantity: item.quantity,
      lineTotalKobo,
    });
    quote.subtotalKobo += lineTotalKobo;
  }
  quote.deliveryKobo = quote.lines.length > 0 ? deliveryFeeKobo : 0;
  quote.totalKobo = quote.subtotalKobo + quote.deliveryKobo;
  return quote;
}

export type NewOrder = {
  id: string;
  reference: string;
  customer: { name: string; phone: string; email: string; address: string; note?: string };
  quote: CartQuote;
};

/** Writes the order and its items in one D1 batch (a single transaction). */
export async function createOrder(db: D1Database, o: NewOrder): Promise<void> {
  const insertOrder = db
    .prepare(
      `INSERT INTO orders (id, reference, customer_name, customer_phone, customer_email, delivery_address, note,
         subtotal_kobo, delivery_kobo, total_kobo)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
    )
    .bind(
      o.id,
      o.reference,
      o.customer.name,
      o.customer.phone,
      o.customer.email,
      o.customer.address,
      o.customer.note ?? null,
      o.quote.subtotalKobo,
      o.quote.deliveryKobo,
      o.quote.totalKobo,
    );
  const insertItems = o.quote.lines.map((l) =>
    db
      .prepare(
        `INSERT INTO order_items (id, order_id, product_id, product_name, unit_price_kobo, quantity, line_total_kobo)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(crypto.randomUUID(), o.id, l.productId, l.name, l.unitPriceKobo, l.quantity, l.lineTotalKobo),
  );
  await db.batch([insertOrder, ...insertItems]);
}

type OrderRow = {
  id: string;
  reference: string;
  status: OrderStatus;
  subtotal_kobo: number;
  delivery_kobo: number;
  total_kobo: number;
  created_at: string;
  paid_at: string | null;
};

export async function getOrderSummary(db: D1Database, reference: string): Promise<OrderSummary | null> {
  const order = await db
    .prepare("SELECT id, reference, status, subtotal_kobo, delivery_kobo, total_kobo, created_at, paid_at FROM orders WHERE reference = ?1")
    .bind(reference)
    .first<OrderRow>();
  if (!order) return null;
  const { results } = await db
    .prepare("SELECT product_name, unit_price_kobo, quantity, line_total_kobo FROM order_items WHERE order_id = ?1 ORDER BY rowid")
    .bind(order.id)
    .all<{ product_name: string; unit_price_kobo: number; quantity: number; line_total_kobo: number }>();
  return {
    reference: order.reference,
    status: order.status,
    items: results.map((r) => ({
      productName: r.product_name,
      unitPriceKobo: r.unit_price_kobo,
      quantity: r.quantity,
      lineTotalKobo: r.line_total_kobo,
    })),
    subtotalKobo: order.subtotal_kobo,
    deliveryKobo: order.delivery_kobo,
    totalKobo: order.total_kobo,
    createdAt: order.created_at,
    paidAt: order.paid_at,
  };
}

/**
 * Applies a Paystack transaction (from the verify API or a signed webhook) to its order.
 * Idempotent: each event is recorded once in payment_events, and every status change is
 * conditional on the current status, so replays and races change nothing.
 * An order is only marked paid when Paystack reports success for exactly its total in NGN.
 */
export async function applyTransaction(db: D1Database, tx: PaystackTransaction, eventName: string): Promise<void> {
  const order = await db.prepare("SELECT id, total_kobo FROM orders WHERE reference = ?1").bind(tx.reference).first<{ id: string; total_kobo: number }>();
  if (!order) {
    console.warn("[payments] transaction for unknown order", tx.reference);
    return;
  }
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db
      .prepare("INSERT OR IGNORE INTO payment_events (id, event_key, reference, event) VALUES (?1, ?2, ?3, ?4)")
      .bind(crypto.randomUUID(), `${eventName}:${tx.id}:${tx.status}`, tx.reference, eventName),
  ];

  if (tx.status === "success") {
    if (paysOrderInFull(tx, order.total_kobo)) {
      statements.push(
        db
          .prepare(
            `UPDATE orders SET status = 'paid', paystack_transaction_id = ?2, paid_kobo = ?3, paid_at = ?4, status_reason = NULL, updated_at = ?5
             WHERE id = ?1 AND status IN ('pending', 'failed')`,
          )
          .bind(order.id, String(tx.id), tx.amount, tx.paid_at ?? now, now),
      );
    } else {
      statements.push(
        db
          .prepare(
            `UPDATE orders SET status = 'needs_review', paystack_transaction_id = ?2, paid_kobo = ?3, status_reason = ?4, updated_at = ?5
             WHERE id = ?1 AND status IN ('pending', 'failed')`,
          )
          .bind(order.id, String(tx.id), tx.amount, `Paystack asked for ${tx.requested_amount ?? tx.amount} and charged ${tx.amount} (${tx.currency}, kobo); the order total is ${order.total_kobo}`, now),
      );
    }
  } else if (tx.status === "failed") {
    statements.push(
      db
        .prepare("UPDATE orders SET status = 'failed', status_reason = 'Payment failed', updated_at = ?2 WHERE id = ?1 AND status = 'pending'")
        .bind(order.id, now),
    );
  }
  // Other statuses (abandoned, ongoing, pending) leave the order pending: the customer can still pay.
  await db.batch(statements);
}

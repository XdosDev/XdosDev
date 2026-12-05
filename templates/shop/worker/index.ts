import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { CheckoutResult, Product } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";
import { cartSchema, checkoutSchema, orderReferenceSchema } from "@shared/checkout";
import { applyTransaction, createOrder, getOrderSummary, newOrderReference, quoteCart } from "./lib/orders";
import { servePhoto } from "./lib/photos";
import { initializeTransaction, isValidWebhookSignature, PaystackError, verifyTransaction, type PaystackTransaction } from "./lib/paystack";

/**
 * PAYSTACK_SECRET_KEY is a Worker secret that Xdosdev sets when the site is published.
 * It is never in code, config or the preview; without it, online payment is switched off.
 */
type Bindings = Env & { PAYSTACK_SECRET_KEY?: string };

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

app.use(secureHeaders());

const fail = (code: string, message: string, details?: unknown) => ({
  success: false as const,
  error: { code, message, ...(details !== undefined ? { details } : {}) },
});

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json(fail("HTTP_ERROR", err.message), err.status);
  if (err instanceof z.ZodError) return c.json(fail("VALIDATION_ERROR", "Some values are not valid.", z.flattenError(err)), 400);
  console.error("[api] unhandled", err);
  return c.json(fail("INTERNAL_ERROR", "Something went wrong. Please try again."), 500);
});

app.notFound((c) => c.json(fail("NOT_FOUND", "Not found."), 404));

app.get("/health", (c) => c.json({ success: true, data: { ok: true, business: siteConfig.businessName } }));

type ProductRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_kobo: number;
  image_url: string | null;
  in_stock: number;
};

const toProduct = (r: ProductRow): Product => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  priceKobo: r.price_kobo,
  imageUrl: r.image_url,
  inStock: r.in_stock === 1,
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});

/** GET /api/products — public catalogue, paginated. */
app.get("/products", async (c) => {
  const { page, pageSize } = listQuery.parse(c.req.query());
  const [rows, count] = await c.env.DB.batch([
    c.env.DB.prepare(
      "SELECT id, slug, name, description, price_kobo, image_url, in_stock FROM products ORDER BY sort_order, created_at LIMIT ?1 OFFSET ?2",
    ).bind(pageSize, (page - 1) * pageSize),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM products"),
  ]);
  const total = (count!.results[0] as { total: number }).total;
  return c.json({
    success: true,
    data: (rows!.results as ProductRow[]).map(toProduct),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

/** GET /api/products/:slug — one product. */
app.get("/products/:slug", async (c) => {
  const slug = z.string().regex(/^[a-z0-9-]{1,80}$/).parse(c.req.param("slug"));
  const row = await c.env.DB.prepare(
    "SELECT id, slug, name, description, price_kobo, image_url, in_stock FROM products WHERE slug = ?1",
  )
    .bind(slug)
    .first<ProductRow>();
  if (!row) return c.json(fail("NOT_FOUND", "Product not found."), 404);
  return c.json({ success: true, data: toProduct(row) });
});

/** GET /api/photos/:key — a product photo from this shop's R2 bucket. */
app.get("/photos/:key", (c) => servePhoto(c.env.PHOTOS, c.req.param("key"), c.req.raw.headers));

/** POST /api/cart/quote — prices a cart from the catalogue (current prices, stock, delivery, total). */
app.post("/cart/quote", async (c) => {
  const body = await c.req.json().catch(() => null);
  const { items } = z.object({ items: cartSchema }).parse(body);
  return c.json({ success: true, data: await quoteCart(c.env.DB, items, siteConfig.deliveryFeeKobo) });
});

/** GET /api/checkout/status — whether online payment is switched on for this site. */
app.get("/checkout/status", (c) => c.json({ success: true, data: { paymentsEnabled: Boolean(c.env.PAYSTACK_SECRET_KEY) } }));

/**
 * POST /api/checkout — creates a pending order from the server-priced cart and starts a
 * Paystack payment for exactly that total. Returns the Paystack page to send the customer to.
 */
app.post("/checkout", async (c) => {
  const secretKey = c.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    return c.json(fail("PAYMENTS_NOT_CONFIGURED", "Online payment isn't switched on for this shop yet. You can order on WhatsApp instead."), 503);
  }
  const body = await c.req.json().catch(() => null);
  const input = checkoutSchema.parse(body);
  const quote = await quoteCart(c.env.DB, input.items, siteConfig.deliveryFeeKobo);
  if (quote.unavailable.length > 0) {
    return c.json(fail("CART_CHANGED", "Some items in your cart are no longer available. Please review your cart.", quote.unavailable), 409);
  }
  if (quote.totalKobo < 100) return c.json(fail("VALIDATION_ERROR", "The order total is too small to pay online."), 400);

  const order = { id: crypto.randomUUID(), reference: newOrderReference(), customer: input.customer, quote };
  await createOrder(c.env.DB, order);

  try {
    const tx = await initializeTransaction(secretKey, {
      email: input.customer.email,
      amountKobo: quote.totalKobo,
      reference: order.reference,
      callbackUrl: `${new URL(c.req.url).origin}/order/${order.reference}`,
      orderId: order.id,
    });
    const result: CheckoutResult = { reference: order.reference, authorizationUrl: tx.authorization_url };
    return c.json({ success: true, data: result }, 201);
  } catch (err) {
    if (err instanceof PaystackError) {
      await c.env.DB.prepare(
        "UPDATE orders SET status = 'failed', status_reason = 'Payment could not be started', updated_at = ?2 WHERE id = ?1 AND status = 'pending'",
      )
        .bind(order.id, new Date().toISOString())
        .run();
      return c.json(fail("PAYMENT_UNAVAILABLE", "We couldn't start the payment. Please try again in a minute, or order on WhatsApp."), 502);
    }
    throw err;
  }
});

/**
 * GET /api/orders/:reference — the order's public summary (no contact details).
 * While the order is pending it asks Paystack for the latest status, so the customer sees
 * "paid" as soon as they return even if the webhook hasn't arrived yet.
 */
app.get("/orders/:reference", async (c) => {
  const reference = orderReferenceSchema.parse(c.req.param("reference"));
  let order = await getOrderSummary(c.env.DB, reference);
  if (!order) return c.json(fail("NOT_FOUND", "Order not found."), 404);
  const secretKey = c.env.PAYSTACK_SECRET_KEY;
  if (order.status === "pending" && secretKey) {
    try {
      await applyTransaction(c.env.DB, await verifyTransaction(secretKey, reference), "verify");
      order = (await getOrderSummary(c.env.DB, reference)) ?? order;
    } catch (err) {
      // Paystack answers 400 for a transaction the customer hasn't started paying yet: still pending.
      if (!(err instanceof PaystackError)) throw err;
    }
  }
  return c.json({ success: true, data: order });
});

/**
 * POST /api/paystack/webhook — Paystack's server-to-server payment notice. Only bodies signed
 * with this shop's secret key are accepted; the order is marked paid only for the exact total.
 */
app.post("/paystack/webhook", async (c) => {
  const secretKey = c.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) return c.json(fail("PAYMENTS_NOT_CONFIGURED", "Payments are not configured."), 503);
  const raw = await c.req.text();
  if (raw.length > 100_000 || !(await isValidWebhookSignature(secretKey, raw, c.req.header("x-paystack-signature")))) {
    return c.json(fail("INVALID_SIGNATURE", "Invalid signature."), 401);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return c.json(fail("VALIDATION_ERROR", "Body must be JSON."), 400);
  }
  const event = z
    .object({
      event: z.string(),
      data: z.object({
        id: z.number(),
        reference: z.string(),
        status: z.string(),
        amount: z.number().int(),
        requested_amount: z.number().int().nullable().optional(),
        currency: z.string(),
        paid_at: z.string().nullable().optional(),
      }).loose(),
    })
    .loose()
    .safeParse(json);
  // Acknowledge events we don't act on so Paystack stops retrying them.
  if (!event.success || event.data.event !== "charge.success" || !orderReferenceSchema.safeParse(event.data.data.reference).success) {
    return c.json({ success: true, data: { received: true } });
  }
  const tx: PaystackTransaction = { ...event.data.data, paid_at: event.data.data.paid_at ?? null };
  await applyTransaction(c.env.DB, tx, event.data.event);
  return c.json({ success: true, data: { received: true } });
});

export default app;

import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { Product } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";

const app = new Hono<{ Bindings: Env }>().basePath("/api");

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

export default app;

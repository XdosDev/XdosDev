import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { EnquiryResult, Service } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";
import { enquirySchema } from "@shared/enquiry";
import { servePhoto } from "./lib/photos";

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

/** GET /api/photos/:key — a photo from this site's R2 bucket (uploaded by the owner in Xdosdev). */
app.get("/photos/:key", (c) => servePhoto(c.env.PHOTOS, c.req.param("key"), c.req.raw.headers));

type ServiceRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_from_kobo: number | null;
  duration_minutes: number | null;
  image_url: string | null;
};

const toService = (r: ServiceRow): Service => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  priceFromKobo: r.price_from_kobo,
  durationMinutes: r.duration_minutes,
  imageUrl: r.image_url,
});

const SERVICE_COLUMNS = "id, slug, name, description, price_from_kobo, duration_minutes, image_url";

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});

/** GET /api/services — active services, paginated. */
app.get("/services", async (c) => {
  const { page, pageSize } = listQuery.parse(c.req.query());
  const [rows, count] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT ${SERVICE_COLUMNS} FROM services WHERE active = 1 ORDER BY sort_order, created_at LIMIT ?1 OFFSET ?2`).bind(
      pageSize,
      (page - 1) * pageSize,
    ),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM services WHERE active = 1"),
  ]);
  const total = (count!.results[0] as { total: number }).total;
  return c.json({
    success: true,
    data: (rows!.results as ServiceRow[]).map(toService),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

/** GET /api/services/:slug — one active service. */
app.get("/services/:slug", async (c) => {
  const slug = z.string().regex(/^[a-z0-9-]{1,80}$/).parse(c.req.param("slug"));
  const row = await c.env.DB.prepare(`SELECT ${SERVICE_COLUMNS} FROM services WHERE slug = ?1 AND active = 1`).bind(slug).first<ServiceRow>();
  if (!row) return c.json(fail("NOT_FOUND", "Service not found."), 404);
  return c.json({ success: true, data: toService(row) });
});

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L: easy to read out on the phone

function enquiryReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `ENQ-${Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("")}`;
}

/** POST /api/enquiries — a booking or enquiry from the site's form. */
app.post("/enquiries", async (c) => {
  const body = await c.req.json().catch(() => null);
  const input = enquirySchema.parse(body);
  // Spam bots fill the hidden "website" field; accept silently so they don't retry, store nothing.
  if (input.website) return c.json({ success: true, data: { reference: enquiryReference() } satisfies EnquiryResult }, 201);

  let serviceName: string | null = null;
  if (input.serviceId) {
    const svc = await c.env.DB.prepare("SELECT name FROM services WHERE id = ?1 AND active = 1").bind(input.serviceId).first<{ name: string }>();
    if (!svc) return c.json(fail("VALIDATION_ERROR", "That service is no longer offered. Please choose another.", { fieldErrors: { serviceId: ["Choose another service."] } }), 400);
    serviceName = svc.name;
  }

  const reference = enquiryReference();
  await c.env.DB.prepare(
    `INSERT INTO enquiries (id, reference, name, phone, email, service_id, service_name, preferred_date, message)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
  )
    .bind(
      crypto.randomUUID(),
      reference,
      input.name,
      input.phone,
      input.email || null,
      input.serviceId || null,
      serviceName,
      input.preferredDate || null,
      input.message,
    )
    .run();
  return c.json({ success: true, data: { reference } satisfies EnquiryResult }, 201);
});

export default app;

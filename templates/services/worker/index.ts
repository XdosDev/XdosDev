import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { EnquiryReceipt, Service } from "@shared/api-types";
import { siteConfig } from "@shared/site-config";
import { enquirySchema, isBookableDate } from "@shared/enquiry";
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

/** GET /api/photos/:key — an owner-uploaded photo from this site's R2 bucket. */
app.get("/photos/:key", (c) => servePhoto(c.env.PHOTOS, c.req.param("key"), c.req.raw.headers));

app.get("/health", (c) => c.json({ success: true, data: { ok: true, business: siteConfig.businessName } }));

type ServiceRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  duration_minutes: number | null;
  price_from_kobo: number | null;
  image_url: string | null;
};

const toService = (r: ServiceRow): Service => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  durationMinutes: r.duration_minutes,
  priceFromKobo: r.price_from_kobo,
  imageUrl: r.image_url,
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});

/** GET /api/services — the services on offer, paginated. */
app.get("/services", async (c) => {
  const { page, pageSize } = listQuery.parse(c.req.query());
  const [rows, count] = await c.env.DB.batch([
    c.env.DB.prepare(
      "SELECT id, slug, name, description, duration_minutes, price_from_kobo, image_url FROM services WHERE active = 1 ORDER BY sort_order, created_at LIMIT ?1 OFFSET ?2",
    ).bind(pageSize, (page - 1) * pageSize),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM services WHERE active = 1"),
  ]);
  const total = (count!.results[0] as { total: number }).total;
  return c.json({
    success: true,
    data: (rows!.results as ServiceRow[]).map(toService),
    meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

/** How many enquiries one IP address may send per hour (spam limit). */
const ENQUIRIES_PER_HOUR = 5;
/** Spam-limit IP hashes are cleared after this many days (as the privacy notice says). */
const IP_HASH_DAYS = 30;
/** Enquiries are deleted this many days after they were last updated (the privacy notice says 12 months). */
const ENQUIRY_RETENTION_DAYS = 365;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newEnquiryReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return `ENQ-${[...bytes].map((b) => alphabet[b % alphabet.length]).join("")}`;
}

/**
 * POST /api/enquiries — saves a booking request or enquiry. Validated with the same schema as
 * the form; the preferred date must be from today (Lagos) on; at most 5 per hour per sender.
 * Returns only a reference — nothing the visitor typed is echoed back.
 */
app.post("/enquiries", async (c) => {
  const body = await c.req.json().catch(() => null);
  const input = enquirySchema.parse(body);
  if (input.preferredDate && !isBookableDate(input.preferredDate)) {
    return c.json(fail("VALIDATION_ERROR", "Choose a date from today onwards.", { fieldErrors: { preferredDate: ["Choose a date from today onwards."] } }), 400);
  }

  let serviceName: string | null = null;
  if (input.serviceId) {
    const service = await c.env.DB.prepare("SELECT name FROM services WHERE id = ?1 AND active = 1").bind(input.serviceId).first<{ name: string }>();
    if (!service) return c.json(fail("VALIDATION_ERROR", "That service is no longer available. Please choose another.", { fieldErrors: { serviceId: ["Choose a service from the list."] } }), 400);
    serviceName = service.name;
  }

  const ip = c.req.header("cf-connecting-ip") ?? null;
  const ipHash = ip ? await sha256Hex(`${siteConfig.businessName}:${ip}`) : null;
  const now = new Date();
  if (ipHash) {
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const recent = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM enquiries WHERE ip_hash = ?1 AND created_at > ?2")
      .bind(ipHash, hourAgo)
      .first<{ n: number }>();
    if ((recent?.n ?? 0) >= ENQUIRIES_PER_HOUR) {
      return c.json(fail("RATE_LIMITED", "You've sent several requests already. Please wait a while, or contact us on WhatsApp."), 429);
    }
  }

  const reference = newEnquiryReference();
  const stamp = now.toISOString();
  const expiredHashes = new Date(now.getTime() - IP_HASH_DAYS * 86_400_000).toISOString();
  const expiredEnquiries = new Date(now.getTime() - ENQUIRY_RETENTION_DAYS * 86_400_000).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO enquiries (id, reference, service_id, service_name, name, phone, email, preferred_date, time_of_day, message, consent_at, ip_hash, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?11, ?11)`,
    ).bind(
      crypto.randomUUID(),
      reference,
      input.serviceId,
      serviceName,
      input.name,
      input.phone,
      input.email,
      input.preferredDate,
      input.timeOfDay,
      input.message,
      stamp,
      ipHash,
    ),
    // Housekeeping on each new enquiry keeps the privacy notice's retention promises.
    c.env.DB.prepare("UPDATE enquiries SET ip_hash = NULL WHERE ip_hash IS NOT NULL AND created_at < ?1").bind(expiredHashes),
    c.env.DB.prepare("DELETE FROM enquiries WHERE updated_at < ?1").bind(expiredEnquiries),
  ]);

  const receipt: EnquiryReceipt = { reference, serviceName };
  return c.json({ success: true, data: receipt }, 201);
});

export default app;

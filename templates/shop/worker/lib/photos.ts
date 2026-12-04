import { z } from "zod";

/**
 * Photos the owner uploaded in the Xdosdev builder, stored in this site's own R2 bucket.
 * Keys are "<uuid>.<jpg|png|webp>" and never change, so responses can be cached for a year.
 * Use them in the site as "/api/photos/<key>".
 */
export const photoKeySchema = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/, "Invalid photo.");

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

const notFound = () => Response.json({ success: false, error: { code: "NOT_FOUND", message: "Photo not found." } }, { status: 404 });

export async function servePhoto(bucket: R2Bucket, rawKey: string | undefined, requestHeaders: Headers): Promise<Response> {
  const parsed = photoKeySchema.safeParse(rawKey);
  if (!parsed.success) return notFound();
  const key = parsed.data;
  const obj = await bucket.get(key, { onlyIf: requestHeaders });
  if (!obj) return notFound();
  const headers = new Headers({
    // Content type comes from the key's extension, which the builder set from the file's bytes.
    "content-type": TYPES[key.split(".").pop()!]!,
    "cache-control": "public, max-age=31536000, immutable",
    etag: obj.httpEtag,
    "x-content-type-options": "nosniff",
  });
  if (!("body" in obj)) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
}

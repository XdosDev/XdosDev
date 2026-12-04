import { z } from "zod";
import { PHOTO_LIMITS } from "@/config/photos";

export const photoLabelSchema = z
  .string()
  .trim()
  .min(2, "Say what the photo shows, e.g. \"Red Ankara tote bag\".")
  .max(PHOTO_LIMITS.maxLabelChars, `Keep the description under ${PHOTO_LIMITS.maxLabelChars} characters.`);

export const updatePhotoSchema = z.object({ label: photoLabelSchema });

export const PHOTO_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;
export type PhotoExt = keyof typeof PHOTO_TYPES;

/** Client-side check before upload (the server checks the file's bytes, not its declared type). */
export const ACCEPTED_PHOTO_MIME = Object.values(PHOTO_TYPES);

/** Identifies JPEG, PNG and WebP by their first bytes; anything else (SVG, HTML, …) is refused. */
export function detectPhotoType(bytes: Uint8Array): PhotoExt | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return "png";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}

/** The address a photo has on the generated site. */
export const sitePhotoUrl = (key: string) => `/api/photos/${key}`;

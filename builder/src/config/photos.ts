/** Limits for photos owners upload for their sites. Change numbers here, not in code. */
export const PHOTO_LIMITS = {
  /** Largest photo accepted, in bytes (2 MB: a phone photo resized for the web). */
  maxBytes: 2 * 1024 * 1024,
  /** Photos one project may hold. */
  maxPerProject: 60,
  /** Longest label (alt text). */
  maxLabelChars: 120,
} as const;

/** Local R2 bucket name used by both templates' wrangler config (binding PHOTOS). */
export const TEMPLATE_PHOTOS_BUCKET = "xdosdev-template-photos";

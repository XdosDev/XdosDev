import { z } from "zod";
import raw from "./site.config.json";

/**
 * The business details this site is built from. The Xdosdev builder writes
 * site.config.json from the owner's questionnaire; the AI agent edits it when the
 * owner asks for changes. Everything else in the template reads from here.
 */
export const siteConfigSchema = z.object({
  businessName: z.string().min(2).max(80),
  tagline: z.string().max(160),
  city: z.string().max(60),
  /** E.164 without "+", e.g. 2348031234567 — used for WhatsApp click-to-chat. */
  whatsappNumber: z
    .string()
    .regex(/^234[789][01]\d{8}$/, "WhatsApp number must be a Nigerian number like 2348031234567")
    .nullable(),
  currency: z.literal("NGN"),
  colors: z.object({
    primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    primaryForeground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
  logoUrl: z.string().url().nullable(),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

/** Validated at import time so a bad edit fails the build instead of the live site. */
export const siteConfig: SiteConfig = siteConfigSchema.parse(raw);

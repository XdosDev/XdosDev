import { z } from "zod";
import raw from "./site.config.json";

/**
 * The business details this site is built from. The Xdosdev builder writes
 * site.config.json from the owner's questionnaire; the AI agent edits it when the
 * owner asks for changes. Everything else in the template reads from here.
 */
const nigerianWhatsapp = z.string().regex(/^234[789][01]\d{8}$/, "WhatsApp number must be a Nigerian number like 2348031234567");

export const siteConfigSchema = z.object({
  businessName: z.string().min(2).max(80),
  tagline: z.string().max(160),
  /** What kind of business, shown under the name, e.g. "Family clinic" or "Parish church". */
  kind: z.string().max(60),
  city: z.string().max(60),
  /** Street address shown on the contact section; null hides it. */
  address: z.string().max(200).nullable(),
  /** E.164 without "+", e.g. 2348031234567 — used for WhatsApp click-to-chat and booking. */
  whatsappNumber: nigerianWhatsapp.nullable(),
  /** Phone for calls, E.164 without "+"; null hides the call button. */
  phoneNumber: z.string().regex(/^234\d{10}$/, "Phone number must look like 2348031234567").nullable(),
  contactEmail: z.string().email().nullable(),
  currency: z.literal("NGN"),
  colors: z.object({
    primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    primaryForeground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
  logoUrl: z.string().nullable(),
  /** Hero photo, e.g. "/api/photos/<key>" from the owner's uploaded photos; null shows no photo. */
  heroImageUrl: z.string().nullable(),
  /** Opening hours as the owner says them, e.g. { "days": "Mon – Fri", "hours": "8am – 6pm" }. */
  openingHours: z.array(z.object({ days: z.string().min(1).max(40), hours: z.string().min(1).max(40) })).max(10),
  /** Label of the main button and form, e.g. "Book an appointment", "Send a prayer request". */
  enquiryLabel: z.string().min(3).max(40),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

/** Validated at import time so a bad edit fails the build instead of the live site. */
export const siteConfig: SiteConfig = siteConfigSchema.parse(raw);

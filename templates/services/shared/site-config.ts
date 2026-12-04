import { z } from "zod";
import raw from "./site.config.json";

/**
 * The business details this site is built from. The Xdosdev builder writes
 * site.config.json from the owner's details; the AI agent edits it when the owner asks
 * for changes. Everything else in the template reads from here.
 */
export const BUSINESS_TYPES = ["clinic", "church", "school", "other"] as const;

export const siteConfigSchema = z.object({
  businessName: z.string().min(2).max(80),
  /** Shapes the wording of the privacy notice (health data for clinics, children's data for schools). */
  businessType: z.enum(BUSINESS_TYPES),
  tagline: z.string().max(160),
  about: z.string().max(1200),
  city: z.string().max(60),
  /** Street address shown in the footer and contact section. */
  address: z.string().max(200).nullable(),
  /** Phone number for calls, as the owner writes it, e.g. "0803 123 4567". */
  phoneNumber: z.string().max(30).nullable(),
  /** E.164 without "+", e.g. 2348031234567 — used for WhatsApp click-to-chat. */
  whatsappNumber: z
    .string()
    .regex(/^234[789][01]\d{8}$/, "WhatsApp number must be a Nigerian number like 2348031234567")
    .nullable(),
  contactEmail: z.string().email().nullable(),
  openingHours: z.array(z.object({ days: z.string().min(1).max(40), hours: z.string().min(1).max(60) })).max(10),
  enquiry: z.object({
    /** e.g. "Book an appointment", "Admissions enquiry", "Send a prayer request". */
    heading: z.string().min(2).max(60),
    buttonLabel: z.string().min(2).max(30),
    /** Ask for a preferred date and time of day (appointments, school visits). */
    askPreferredDate: z.boolean(),
  }),
  colors: z.object({
    primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    primaryForeground: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }),
  /** Logo, e.g. "/api/photos/<key>" from the owner's uploaded photos, or null. */
  logoUrl: z.string().nullable(),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;

/** Validated at import time so a bad edit fails the build instead of the live site. */
export const siteConfig: SiteConfig = siteConfigSchema.parse(raw);

/** tel: link for the phone number (digits and a leading + only). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

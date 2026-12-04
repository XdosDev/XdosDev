import { z } from "zod";

/** Booking / enquiry form, shared by the React form and the Worker API. */
export const nigerianPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(?:\+?234|0)[789][01]\d{8}$/.test(v), "Enter a Nigerian mobile number, e.g. 0803 123 4567.")
  .transform((v) => `+234${v.replace(/^(?:\+?234|0)/, "")}`);

/** yyyy-mm-dd, today or within the next 6 months (checked against the visitor's date on the client, UTC on the server). */
export const preferredDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
  .refine((d) => {
    const t = Date.parse(`${d}T00:00:00Z`);
    if (Number.isNaN(t)) return false;
    const today = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
    return t >= today - 86_400_000 && t <= today + 183 * 86_400_000;
  }, "Choose a date from today up to six months ahead.");

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80, "Name is too long."),
  phone: nigerianPhoneSchema,
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid email address, or leave it empty.").max(120)]).optional(),
  serviceId: z.string().trim().max(64).optional(),
  preferredDate: z.union([z.literal(""), preferredDateSchema]).optional(),
  message: z.string().trim().min(5, "Tell us a little about what you need.").max(1000, "Keep the message under 1000 characters."),
  /** The visitor agreed to the privacy notice (NDPA 2023 transparency requirement). */
  acceptedPrivacy: z.literal(true, { message: "Please confirm you've read the privacy notice." }),
  /** Honeypot: hidden from people, filled in by spam bots. The server stores nothing when it's set. */
  website: z.string().max(500).optional(),
});

export type EnquiryInput = z.input<typeof enquirySchema>;

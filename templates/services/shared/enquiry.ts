import { z } from "zod";

/**
 * Booking / enquiry input, shared by the React form and the Worker API so both validate
 * the same way. The server also checks the date against today in Lagos.
 */
export const TIME_OF_DAY = ["morning", "afternoon", "evening"] as const;
export const TIME_OF_DAY_LABEL: Record<(typeof TIME_OF_DAY)[number], string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};
/** How far ahead a preferred date may be. */
export const MAX_DAYS_AHEAD = 180;

/** Nigerian mobile number in local (0803…) or international (+234803… / 234803…) form → +234803… */
export const nigerianPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(?:\+?234|0)[789][01]\d{8}$/.test(v), "Enter a Nigerian mobile number, e.g. 0803 123 4567.")
  .transform((v) => `+234${v.replace(/^(?:\+?234|0)/, "")}`);

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "Name is too long."),
  phone: nigerianPhoneSchema,
  email: z
    .string()
    .trim()
    .max(120, "Email is too long.")
    .transform((v) => (v === "" ? null : v.toLowerCase()))
    .pipe(z.email("Enter a valid email address.").nullable())
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  /** Service id from GET /api/services, or null for a general enquiry. */
  serviceId: z.string().trim().max(64).nullable().optional().transform((v) => (v ? v : null)),
  /** yyyy-mm-dd */
  preferredDate: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.iso.date("Choose a valid date.").nullable())
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  timeOfDay: z.enum(TIME_OF_DAY).nullable().optional().transform((v) => v ?? null),
  message: optionalText(1000, "Keep your message under 1000 characters."),
  consent: z.literal(true, "Please agree so we can use your details to reply to you."),
  /** Honeypot: hidden from people, filled in by spam bots. Must stay empty. */
  website: z.string().max(0).optional(),
});

export type EnquiryInput = z.input<typeof enquirySchema>;
export type Enquiry = z.output<typeof enquirySchema>;

export const enquiryReferenceSchema = z.string().regex(/^ENQ-[A-Z0-9]{8}$/);

/** Today's date in Lagos (UTC+1, no daylight saving) as yyyy-mm-dd. */
export function lagosToday(now = new Date()): string {
  return new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Whether a yyyy-mm-dd date is between today (Lagos) and MAX_DAYS_AHEAD days from now. */
export function isBookableDate(date: string, now = new Date()): boolean {
  const today = lagosToday(now);
  const last = lagosToday(new Date(now.getTime() + MAX_DAYS_AHEAD * 86_400_000));
  return date >= today && date <= last;
}

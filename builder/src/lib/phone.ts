import { z } from "zod";

/**
 * Normalises a Nigerian mobile number to E.164 (+234XXXXXXXXXX).
 * Accepts 08031234567, 8031234567, 2348031234567, +234 803 123 4567.
 * Returns null when it is not a valid Nigerian mobile number.
 */
export function normaliseNigerianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "").replace(/^\+/, "");
  let national: string;
  if (/^234\d{10}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{10}$/.test(digits)) national = digits.slice(1);
  else if (/^\d{10}$/.test(digits)) national = digits;
  else return null;
  // Nigerian mobile numbers start with 7, 8 or 9 after the trunk prefix.
  if (!/^[789][01]\d{8}$/.test(national)) return null;
  return `+234${national}`;
}

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Enter your phone number.")
  .transform((v, ctx) => {
    const n = normaliseNigerianPhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a valid Nigerian mobile number, e.g. 0803 123 4567." });
      return z.NEVER;
    }
    return n;
  });

/** +2348031234567 → +234 803 *** 4567 (for display and logs). */
export function maskPhone(e164: string): string {
  if (!e164.startsWith("+234") || e164.length !== 14) return "***";
  return `+234 ${e164.slice(4, 7)} *** ${e164.slice(10)}`;
}

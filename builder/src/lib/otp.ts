import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
/** Limits on code requests. */
export const OTP_PHONE_LIMIT = { count: 3, windowMs: 15 * 60 * 1000 };
export const OTP_IP_LIMIT = { count: 10, windowMs: 60 * 60 * 1000 };

export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/** Binds the code to its challenge id so a hash can't be replayed across challenges. */
export function hashOtp(challengeId: string, code: string, secret = env().AUTH_SECRET): string {
  return createHmac("sha256", secret).update(`${challengeId}:${code}`).digest("hex");
}

export function verifyOtpHash(challengeId: string, code: string, expectedHash: string, secret?: string) {
  const actual = Buffer.from(hashOtp(challengeId, code, secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

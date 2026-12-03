import { prisma } from "@/lib/db";
import { ApiError, assertSameOrigin, clientIp, handler, ok, parseJson, userAgent } from "@/lib/api";
import { otpVerifySchema } from "@/lib/validation/auth";
import { OTP_MAX_ATTEMPTS, verifyOtpHash } from "@/lib/otp";
import { adminPhones } from "@/lib/env";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/session";
import { ensureSignupGrant } from "@/lib/services/credits";

/** POST /api/auth/otp/verify — public; exchanges a valid code for a session cookie. */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const { challengeId, code } = await parseJson(req, otpVerifySchema);

  const challenge = await prisma.otpChallenge.findUnique({ where: { id: challengeId } });
  if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date()) {
    throw new ApiError("VALIDATION_ERROR", "This code has expired. Please ask for a new one.");
  }

  // Count the attempt atomically before checking, so parallel guesses can't exceed the limit.
  const counted = await prisma.otpChallenge.updateMany({
    where: { id: challengeId, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) {
    throw new ApiError("RATE_LIMITED", "Too many wrong tries. Please ask for a new code.");
  }

  if (!verifyOtpHash(challengeId, code, challenge.codeHash)) {
    const left = OTP_MAX_ATTEMPTS - (challenge.attempts + 1);
    throw new ApiError(
      "VALIDATION_ERROR",
      left > 0 ? `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Please ask for a new code.",
    );
  }

  const isAdmin = adminPhones().has(challenge.phone);
  const user = await prisma.$transaction(async (tx) => {
    const consumed = await tx.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count === 0) {
      throw new ApiError("VALIDATION_ERROR", "This code has already been used. Please ask for a new one.");
    }
    const existing = await tx.user.findUnique({ where: { phone: challenge.phone }, select: { id: true } });
    const u = await tx.user.upsert({
      where: { phone: challenge.phone },
      create: { phone: challenge.phone, role: isAdmin ? "ADMIN" : "OWNER", lastLoginAt: new Date() },
      update: { role: isAdmin ? "ADMIN" : "OWNER", lastLoginAt: new Date() },
      select: { id: true, phone: true, name: true, role: true },
    });
    if (!existing) {
      await audit({ actorId: u.id, action: "user.create", entityType: "User", entityId: u.id }, req, tx);
    }
    if (await ensureSignupGrant(u.id, tx)) {
      await audit({ actorId: u.id, action: "credits.signup_grant", entityType: "User", entityId: u.id }, req, tx);
    }
    await audit({ actorId: u.id, action: "auth.sign_in", entityType: "User", entityId: u.id }, req, tx);
    return u;
  });

  await createSession(user.id, { ip: clientIp(req), userAgent: userAgent(req) });
  return ok({ user });
});

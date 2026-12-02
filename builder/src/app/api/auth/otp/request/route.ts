import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { ApiError, assertSameOrigin, clientIp, handler, ok, parseJson } from "@/lib/api";
import { otpRequestSchema } from "@/lib/validation/auth";
import { OTP_IP_LIMIT, OTP_PHONE_LIMIT, OTP_TTL_MS, generateOtp, hashOtp } from "@/lib/otp";
import { sendSignInCode } from "@/lib/sms";

/**
 * POST /api/auth/otp/request — public (this is how a user signs in), rate-limited
 * per phone and per IP. Never reveals whether an account exists.
 */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const { phone } = await parseJson(req, otpRequestSchema);
  const ip = clientIp(req);
  const now = Date.now();

  const [phoneCount, ipCount] = await Promise.all([
    prisma.otpChallenge.count({
      where: { phone, createdAt: { gte: new Date(now - OTP_PHONE_LIMIT.windowMs) } },
    }),
    ip
      ? prisma.otpChallenge.count({
          where: { ip, createdAt: { gte: new Date(now - OTP_IP_LIMIT.windowMs) } },
        })
      : Promise.resolve(0),
  ]);
  if (phoneCount >= OTP_PHONE_LIMIT.count || ipCount >= OTP_IP_LIMIT.count) {
    throw new ApiError("RATE_LIMITED", "Too many codes requested. Please wait 15 minutes and try again.");
  }

  const id = randomUUID();
  const code = generateOtp();
  const expiresAt = new Date(now + OTP_TTL_MS);
  await prisma.otpChallenge.create({
    data: { id, phone, codeHash: hashOtp(id, code), expiresAt, ip },
  });

  try {
    await sendSignInCode(phone, code);
  } catch (err) {
    console.error("[auth] SMS send failed", err);
    await prisma.otpChallenge.delete({ where: { id } });
    throw new ApiError("SERVICE_UNAVAILABLE", "We couldn't send the code. Please try again shortly.");
  }

  return ok({ challengeId: id, expiresAt: expiresAt.toISOString() }, { status: 201 });
});

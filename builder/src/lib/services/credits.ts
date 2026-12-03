import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { CREDITS, LAGOS_UTC_OFFSET_MINUTES, MODEL_PRICES } from "@/config/ai";

type Tx = Prisma.TransactionClient | typeof prisma;

export async function creditBalance(userId: string, tx: Tx = prisma): Promise<number> {
  const agg = await tx.creditEntry.aggregate({ where: { userId }, _sum: { delta: true } });
  return agg._sum.delta ?? 0;
}

/** Grants the free signup credits once per account (enforced by a partial unique index). */
export async function ensureSignupGrant(userId: string, tx: Tx = prisma): Promise<boolean> {
  const existing = await tx.creditEntry.findFirst({ where: { userId, reason: "SIGNUP_GRANT" }, select: { id: true } });
  if (existing) return false;
  await tx.creditEntry.create({ data: { userId, delta: CREDITS.signupGrant, reason: "SIGNUP_GRANT" } });
  return true;
}

/** Midnight in Lagos (UTC+1) for the day containing `now`, as a UTC Date. */
export function startOfLagosDay(now = new Date()): Date {
  const offsetMs = LAGOS_UTC_OFFSET_MINUTES * 60_000;
  const lagos = new Date(now.getTime() + offsetMs);
  const midnightLagosAsUtc = Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate());
  return new Date(midnightLagosAsUtc - offsetMs);
}

/** Micro-USD spent by this account on model calls since Lagos midnight. */
export async function spentTodayMicros(userId: string, tx: Tx = prisma): Promise<number> {
  const agg = await tx.aiCall.aggregate({
    where: { userId, createdAt: { gte: startOfLagosDay() } },
    _sum: { costMicros: true },
  });
  return agg._sum.costMicros ?? 0;
}

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** Cost of one call in micro-USD. Returns null for a model with no configured price. */
export function callCostMicros(model: string, usage: TokenUsage): number | null {
  const price = MODEL_PRICES[model];
  if (!price) return null;
  // $/MTok × tokens = micro-USD exactly.
  const micros =
    usage.input_tokens * price.input +
    usage.output_tokens * price.output +
    (usage.cache_creation_input_tokens ?? 0) * price.cacheWrite5m +
    (usage.cache_read_input_tokens ?? 0) * price.cacheRead;
  return Math.ceil(micros);
}

import { prisma } from "@/lib/db";
import { handler, ok } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { creditBalance, spentTodayMicros } from "@/lib/services/credits";
import { AGENT_LIMITS, CREDITS } from "@/config/ai";

/** GET /api/credits — any signed-in user (OWNER or ADMIN), own account only. Balance, today's AI use, paginated ledger. */
export const GET = handler(async (req: Request) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const page = paginationSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = { userId: user.id };
  const [entries, total, balance, spent] = await Promise.all([
    prisma.creditEntry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: { id: true, delta: true, reason: true, createdAt: true, runId: true },
      ...skipTake(page),
    }),
    prisma.creditEntry.count({ where }),
    creditBalance(user.id),
    spentTodayMicros(user.id),
  ]);
  return ok(
    {
      balance,
      perPrompt: CREDITS.perPrompt,
      todayUsedPercent: Math.min(100, Math.round((spent / AGENT_LIMITS.dailySpendCapMicros) * 100)),
      entries,
    },
    { meta: pageMeta(page, total) },
  );
});

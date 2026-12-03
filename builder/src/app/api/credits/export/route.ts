import { prisma } from "@/lib/db";
import { handler } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";

const REASON_LABEL = { SIGNUP_GRANT: "Free welcome credits", PROMPT: "AI request", PROMPT_REFUND: "Refund (AI didn't run)" } as const;

/** GET /api/credits/export — any signed-in user, own account only. CSV of the credits ledger. */
export const GET = handler(async (req: Request) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const rows = await prisma.creditEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
    select: { createdAt: true, reason: true, delta: true, runId: true },
  });
  const csv = toCsv(["Date", "Reason", "Credits", "Request ID"], rows.map((r) => [r.createdAt, REASON_LABEL[r.reason], r.delta, r.runId]));
  await audit({ actorId: user.id, action: "credits.export", entityType: "User", entityId: user.id, metadata: { rows: rows.length } }, req);
  return csvResponse(`xdosdev-credits-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});

import { prisma } from "@/lib/db";
import { handler, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";
import { getAccessibleProject } from "@/lib/services/projects";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/runs/export — project owner or ADMIN. CSV of the prompt history. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const runs = await prisma.agentRun.findMany({
    where: { projectId: project.id },
    orderBy: { startedAt: "desc" },
    take: MAX_EXPORT_ROWS,
    select: { startedAt: true, finishedAt: true, status: true, prompt: true, steps: true, creditsCharged: true, costMicros: true, error: true },
  });
  const csv = toCsv(
    ["Started", "Finished", "Status", "Request", "AI steps", "Credits", "AI cost (USD)", "Problem"],
    runs.map((r) => [r.startedAt, r.finishedAt, r.status, r.prompt, r.steps, r.creditsCharged, (r.costMicros / 1_000_000).toFixed(4), r.error]),
  );
  await audit({ actorId: user.id, action: "agent_run.export", entityType: "Project", entityId: project.id, metadata: { rows: runs.length } }, req);
  return csvResponse(`${project.slug}-history-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});

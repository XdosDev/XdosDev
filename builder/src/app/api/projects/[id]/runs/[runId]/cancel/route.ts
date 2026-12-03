import { assertSameOrigin, handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { getAccessibleProject } from "@/lib/services/projects";
import { requestCancel } from "@/lib/services/agent-runs";

type Ctx = { params: Promise<{ id: string; runId: string }> };

/** POST /api/projects/:id/runs/:runId/cancel — project owner or ADMIN. Stops after the current step. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const params = await ctx.params;
  const project = await getAccessibleProject(user, uuidParam.parse(params.id));
  const runId = uuidParam.parse(params.runId);
  await requestCancel(user, project.id, runId, req);
  return ok({ id: runId, cancelRequested: true });
});

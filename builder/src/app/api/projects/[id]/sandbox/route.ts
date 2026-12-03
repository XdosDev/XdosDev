import { assertSameOrigin, handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { getAccessibleProject } from "@/lib/services/projects";
import { ensureSandbox, sandboxConfigured, sandboxState } from "@/lib/sandbox/sandbox-service";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/sandbox — project owner or ADMIN. Live preview status and address. */
export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  return ok({ configured: sandboxConfigured(), ...(await sandboxState(project.id)) });
});

/** POST /api/projects/:id/sandbox — project owner or ADMIN. Starts (or reconnects) the live preview. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const handle = await ensureSandbox(project.id);
  await audit({ actorId: user.id, action: "sandbox.start", entityType: "Project", entityId: project.id, metadata: { sandboxId: handle.sandbox.sandboxId } }, req);
  return ok({ configured: true, status: "RUNNING", previewUrl: handle.previewUrl, error: null });
});

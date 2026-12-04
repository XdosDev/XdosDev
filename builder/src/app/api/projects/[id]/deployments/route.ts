import { prisma } from "@/lib/db";
import { handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { getAccessibleProject } from "@/lib/services/projects";
import { deploymentSelect } from "@/lib/services/publish";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/deployments — project owner or ADMIN. Publish history, newest first, paginated. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const p = paginationSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const [rows, total] = await prisma.$transaction([
    prisma.projectDeployment.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, ...skipTake(p), select: deploymentSelect }),
    prisma.projectDeployment.count({ where: { projectId: project.id } }),
  ]);
  return ok(rows, { meta: pageMeta(p, total) });
});

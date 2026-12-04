import { prisma } from "@/lib/db";
import { handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { getAccessibleProject } from "@/lib/services/projects";
import { aiConfigured, runSelect } from "@/lib/services/agent-runs";
import { creditBalance } from "@/lib/services/credits";
import { chatQuerySchema } from "@/lib/validation/agent";
import { toChatItems } from "@/lib/agent/display";
import { CREDITS } from "@/config/ai";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/projects/:id/chat — project owner or ADMIN. The newest chat items (cursor-paginated
 * backwards with beforeSeq), the active run, and the owner's credit balance. Polled by the workspace.
 */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const q = chatQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));

  const rows = await prisma.agentMessage.findMany({
    where: { projectId: project.id, ...(q.beforeSeq ? { seq: { lt: q.beforeSeq } } : {}) },
    orderBy: { seq: "desc" },
    take: q.limit + 1,
    select: { seq: true, role: true, content: true, createdAt: true },
  });
  const hasMore = rows.length > q.limit;
  const page = rows.slice(0, q.limit).reverse();

  const [activeRun, lastRun, credits] = await Promise.all([
    prisma.agentRun.findFirst({ where: { projectId: project.id, status: "RUNNING" }, select: runSelect }),
    prisma.agentRun.findFirst({ where: { projectId: project.id }, orderBy: { startedAt: "desc" }, select: runSelect }),
    creditBalance(user.id),
  ]);

  return ok({
    items: toChatItems(page),
    activeRun,
    lastRun,
    credits,
    creditsPerPrompt: CREDITS.perPrompt,
    aiReady: aiConfigured(),
    // Both project types have a template today; kept so a future type can be switched off.
    templateSupported: project.template === "SHOP" || project.template === "SERVICES",
  }, { meta: { hasMore, oldestSeq: page[0]?.seq ?? null } });
});

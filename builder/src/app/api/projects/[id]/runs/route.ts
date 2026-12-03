import { after } from "next/server";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { assertSameOrigin, handler, ok, parseJson, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { getAccessibleProject } from "@/lib/services/projects";
import { createRun, runSelect } from "@/lib/services/agent-runs";
import { startRunSchema } from "@/lib/validation/agent";
import { newAnthropicClient, runAgent } from "@/lib/agent/run-agent";
import { ensureSandbox } from "@/lib/sandbox/sandbox-service";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/runs — project owner or ADMIN. Paginated history of prompts. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const page = paginationSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where = { projectId: project.id };
  const [items, total] = await Promise.all([
    prisma.agentRun.findMany({ where, select: runSelect, orderBy: { startedAt: "desc" }, ...skipTake(page) }),
    prisma.agentRun.count({ where }),
  ]);
  return ok(items, { meta: pageMeta(page, total) });
});

/** POST /api/projects/:id/runs — project owner or ADMIN. Charges credits and starts the AI agent. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const { prompt } = await parseJson(req, startRunSchema);
  const run = await createRun(user, project, prompt, req);

  // The agent keeps working after this response; the chat page polls for progress.
  after(async () => {
    try {
      await runAgent(run.id, {
        client: newAnthropicClient(),
        model: env().ANTHROPIC_MODEL,
        openWorkspace: async (projectId) => (await ensureSandbox(projectId)).workspace,
      });
    } catch (e) {
      console.error("[agent] run crashed", run.id, e);
      await prisma.agentRun.updateMany({
        where: { id: run.id, status: "RUNNING" },
        data: { status: "FAILED", finishedAt: new Date(), error: "Something went wrong while building. Please try again." },
      });
    }
  });
  return ok(run, { status: 201 });
});

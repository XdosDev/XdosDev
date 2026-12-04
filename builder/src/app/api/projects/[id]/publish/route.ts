import { after } from "next/server";
import { assertSameOrigin, handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { getAccessibleProject } from "@/lib/services/projects";
import { getPublishState, runPublish, startPublish, unpublish } from "@/lib/services/publish";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/publish — project owner or ADMIN. Whether the site is online, and the latest publish. */
export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  return ok(await getPublishState(project));
});

/** POST /api/projects/:id/publish — project owner or ADMIN. Starts a publish; the work runs after the response. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const deployment = await startPublish(user, project, req);
  after(() => runPublish(deployment.id));
  return ok(deployment, { status: 202 });
});

/** DELETE /api/projects/:id/publish — project owner or ADMIN. Takes the site offline; its data is kept. */
export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  await unpublish(user, project, req);
  return ok({ live: false });
});

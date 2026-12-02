import { prisma } from "@/lib/db";
import { assertSameOrigin, handler, ok, parseJson, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { updateProjectSchema } from "@/lib/validation/project";
import { getAccessibleProject, projectSelect } from "@/lib/services/projects";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id — the project's owner, or ADMIN. */
export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const id = uuidParam.parse((await ctx.params).id);
  return ok(await getAccessibleProject(user, id));
});

/** PATCH /api/projects/:id — the project's owner, or ADMIN. */
export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const id = uuidParam.parse((await ctx.params).id);
  const input = await parseJson(req, updateProjectSchema);
  const before = await getAccessibleProject(user, id);

  const project = await prisma.$transaction(async (tx) => {
    const p = await tx.project.update({ where: { id: before.id }, data: input, select: projectSelect });
    await audit(
      {
        actorId: user.id,
        action: "project.update",
        entityType: "Project",
        entityId: p.id,
        metadata: { before: { name: before.name, description: before.description }, after: input },
      },
      req,
      tx,
    );
    return p;
  });
  return ok(project);
});

/** DELETE /api/projects/:id — the project's owner, or ADMIN. */
export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const id = uuidParam.parse((await ctx.params).id);
  const project = await getAccessibleProject(user, id);

  await prisma.$transaction(async (tx) => {
    await tx.project.delete({ where: { id: project.id } });
    await audit(
      { actorId: user.id, action: "project.delete", entityType: "Project", entityId: project.id, metadata: { name: project.name, slug: project.slug } },
      req,
      tx,
    );
  });
  return ok({ id: project.id, deleted: true });
});

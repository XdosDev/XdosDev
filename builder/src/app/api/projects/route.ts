import { prisma } from "@/lib/db";
import { assertSameOrigin, handler, ok, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { createProjectSchema, projectListQuerySchema } from "@/lib/validation/project";
import { projectSelect, projectWhere } from "@/lib/services/projects";
import { ApiError } from "@/lib/api";

/** GET /api/projects — OWNER: own projects; ADMIN: may pass scope=all. Paginated. */
export const GET = handler(async (req: Request) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const page = paginationSchema.parse(params);
  const query = projectListQuerySchema.parse(params);
  const where = projectWhere(user, query);

  const [items, total] = await Promise.all([
    prisma.project.findMany({ where, select: projectSelect, orderBy: { createdAt: "desc" }, ...skipTake(page) }),
    prisma.project.count({ where }),
  ]);
  return ok(items, { meta: pageMeta(page, total) });
});

/** POST /api/projects — OWNER or ADMIN; the project is owned by the caller. */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const input = await parseJson(req, createProjectSchema);

  const taken = await prisma.project.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (taken) throw new ApiError("CONFLICT", "That web address is already taken. Please choose another.", { field: "slug" });

  const project = await prisma.$transaction(async (tx) => {
    const p = await tx.project.create({
      data: { ...input, ownerId: user.id },
      select: projectSelect,
    });
    await audit(
      { actorId: user.id, action: "project.create", entityType: "Project", entityId: p.id, metadata: { slug: p.slug, template: p.template } },
      req,
      tx,
    );
    return p;
  });
  return ok(project, { status: 201 });
});

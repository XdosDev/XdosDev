import { after } from "next/server";
import { prisma } from "@/lib/db";
import { assertSameOrigin, handler, ok, parseJson, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { getAccessibleProject } from "@/lib/services/projects";
import { getProjectPhoto, photoSelect, removePhotoFromPreview, withSiteUrl } from "@/lib/services/photos";
import { updatePhotoSchema } from "@/lib/validation/photos";

type Ctx = { params: Promise<{ id: string; photoId: string }> };

async function load(ctx: Ctx, user: Awaited<ReturnType<typeof requireUser>>) {
  const params = await ctx.params;
  const project = await getAccessibleProject(user, uuidParam.parse(params.id));
  const photo = await getProjectPhoto(project.id, uuidParam.parse(params.photoId));
  return { project, photo };
}

/** PATCH /api/projects/:id/photos/:photoId — project owner or ADMIN. Changes the description. */
export const PATCH = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const { project, photo } = await load(ctx, user);
  const input = await parseJson(req, updatePhotoSchema);
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.projectPhoto.update({ where: { id: photo.id }, data: { label: input.label }, select: photoSelect });
    await audit(
      { actorId: user.id, action: "photo.update", entityType: "ProjectPhoto", entityId: photo.id, metadata: { projectId: project.id, before: { label: photo.label }, after: input } },
      req,
      tx,
    );
    return u;
  });
  return ok(withSiteUrl(updated));
});

/** DELETE /api/projects/:id/photos/:photoId — project owner or ADMIN. */
export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const { project, photo } = await load(ctx, user);
  await prisma.$transaction(async (tx) => {
    await tx.projectPhoto.delete({ where: { id: photo.id } });
    await audit(
      { actorId: user.id, action: "photo.delete", entityType: "ProjectPhoto", entityId: photo.id, metadata: { projectId: project.id, key: photo.key, label: photo.label } },
      req,
      tx,
    );
  });
  after(() => removePhotoFromPreview(project.id, photo.key));
  return ok({ id: photo.id, deleted: true });
});

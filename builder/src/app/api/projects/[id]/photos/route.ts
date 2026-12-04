import { after } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, assertSameOrigin, handler, ok, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { pageMeta, paginationSchema, skipTake } from "@/lib/pagination";
import { getAccessibleProject } from "@/lib/services/projects";
import { assertPhotoRoom, newPhotoKey, photoSelect, readPhotoUpload, syncPhotoToPreview, withSiteUrl } from "@/lib/services/photos";
import { PHOTO_LIMITS } from "@/config/photos";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/photos — project owner or ADMIN. Paginated, newest first. */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const p = paginationSchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  const [rows, total] = await prisma.$transaction([
    prisma.projectPhoto.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, ...skipTake(p), select: photoSelect }),
    prisma.projectPhoto.count({ where: { projectId: project.id } }),
  ]);
  return ok(rows.map(withSiteUrl), { meta: { ...pageMeta(p, total), limit: PHOTO_LIMITS.maxPerProject } });
});

/** POST /api/projects/:id/photos — project owner or ADMIN. multipart/form-data: file, label. */
export const POST = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  // Refuse oversized bodies before buffering them (2 MB photo + form overhead).
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > PHOTO_LIMITS.maxBytes + 64 * 1024) {
    throw new ApiError("VALIDATION_ERROR", "That photo is too large. The limit is 2 MB.", { fieldErrors: { file: ["The limit is 2 MB."] } });
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError("VALIDATION_ERROR", "Upload the photo as a form with a file and a description.");
  }
  const upload = await readPhotoUpload(form);
  const key = newPhotoKey(upload.ext);

  const photo = await prisma.$transaction(async (tx) => {
    await assertPhotoRoom(project.id, tx);
    const created = await tx.projectPhoto.create({
      data: {
        projectId: project.id,
        key,
        contentType: upload.contentType,
        sizeBytes: upload.bytes.byteLength,
        label: upload.label,
        data: upload.bytes,
        uploadedById: user.id,
      },
      select: photoSelect,
    });
    await audit(
      { actorId: user.id, action: "photo.create", entityType: "ProjectPhoto", entityId: created.id, metadata: { projectId: project.id, key, sizeBytes: created.sizeBytes, label: created.label } },
      req,
      tx,
    );
    return created;
  });

  // Copy into the running preview after responding, so a slow sandbox doesn't hold up the upload.
  after(() => syncPhotoToPreview(project.id, { key, data: upload.bytes }));
  return ok(withSiteUrl(photo), { status: 201 });
});

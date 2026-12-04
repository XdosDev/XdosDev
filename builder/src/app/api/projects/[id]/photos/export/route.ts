import { prisma } from "@/lib/db";
import { handler, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import { MAX_EXPORT_ROWS, csvResponse, toCsv } from "@/lib/csv";
import { getAccessibleProject } from "@/lib/services/projects";
import { sitePhotoUrl } from "@/lib/validation/photos";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/photos/export — project owner or ADMIN. CSV list of the project's photos (no image data). */
export const GET = handler(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const photos = await prisma.projectPhoto.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: MAX_EXPORT_ROWS,
    select: { label: true, key: true, contentType: true, sizeBytes: true, createdAt: true, uploadedBy: { select: { phone: true } } },
  });
  const csv = toCsv(
    ["Description", "Address on site", "Type", "Size (KB)", "Uploaded", "Uploaded by"],
    photos.map((p) => [p.label, sitePhotoUrl(p.key), p.contentType, Math.round(p.sizeBytes / 1024), p.createdAt, p.uploadedBy?.phone ?? ""]),
  );
  await audit({ actorId: user.id, action: "photo.export", entityType: "Project", entityId: project.id, metadata: { rows: photos.length } }, req);
  return csvResponse(`${project.slug}-photos-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});

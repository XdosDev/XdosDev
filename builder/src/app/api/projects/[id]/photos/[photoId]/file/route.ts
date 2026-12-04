import { prisma } from "@/lib/db";
import { ApiError, handler, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { getAccessibleProject } from "@/lib/services/projects";

type Ctx = { params: Promise<{ id: string; photoId: string }> };

/** GET /api/projects/:id/photos/:photoId/file — project owner or ADMIN. The image itself, for the Photos tab. */
export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const params = await ctx.params;
  const project = await getAccessibleProject(user, uuidParam.parse(params.id));
  const photo = await prisma.projectPhoto.findFirst({
    where: { id: uuidParam.parse(params.photoId), projectId: project.id },
    select: { data: true, contentType: true },
  });
  if (!photo) throw new ApiError("NOT_FOUND", "Photo not found.");
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'",
    },
  });
});

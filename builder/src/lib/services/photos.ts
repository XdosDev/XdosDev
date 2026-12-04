import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api";
import { PHOTO_LIMITS } from "@/config/photos";
import { detectPhotoType, PHOTO_TYPES, photoLabelSchema, sitePhotoUrl } from "@/lib/validation/photos";
import { putPhotosInSandbox, removePhotoFromSandbox } from "@/lib/sandbox/photos-sync";
import { runningSandbox } from "@/lib/sandbox/sandbox-service";

/** Photo fields safe to list. Never the bytes (those come from the file route). */
export const photoSelect = {
  id: true,
  key: true,
  contentType: true,
  sizeBytes: true,
  label: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectPhotoSelect;

export type PhotoRow = Prisma.ProjectPhotoGetPayload<{ select: typeof photoSelect }>;

export const withSiteUrl = <T extends { key: string }>(p: T) => ({ ...p, siteUrl: sitePhotoUrl(p.key) });

/** Reads and checks an uploaded photo from a multipart form: size, real image type, label. */
export async function readPhotoUpload(form: FormData) {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError("VALIDATION_ERROR", "Choose a photo to upload.", { fieldErrors: { file: ["Choose a photo to upload."] } });
  }
  if (file.size > PHOTO_LIMITS.maxBytes) {
    throw new ApiError("VALIDATION_ERROR", "That photo is too large. The limit is 2 MB.", { fieldErrors: { file: ["The limit is 2 MB."] } });
  }
  const label = photoLabelSchema.safeParse(form.get("label") ?? "");
  if (!label.success) {
    throw new ApiError("VALIDATION_ERROR", label.error.issues[0]!.message, { fieldErrors: { label: [label.error.issues[0]!.message] } });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = detectPhotoType(bytes);
  if (!ext) {
    throw new ApiError("VALIDATION_ERROR", "Use a JPEG, PNG or WebP photo.", { fieldErrors: { file: ["Use a JPEG, PNG or WebP photo."] } });
  }
  return { bytes, ext, contentType: PHOTO_TYPES[ext], label: label.data };
}

export function newPhotoKey(ext: string): string {
  return `${randomUUID()}.${ext}`;
}

export async function assertPhotoRoom(projectId: string, tx: Prisma.TransactionClient) {
  const count = await tx.projectPhoto.count({ where: { projectId } });
  if (count >= PHOTO_LIMITS.maxPerProject) {
    throw new ApiError("CONFLICT", `A project can hold up to ${PHOTO_LIMITS.maxPerProject} photos. Delete some you no longer use first.`);
  }
}

/** Loads one photo of a project (already access-checked), or NOT_FOUND. */
export async function getProjectPhoto(projectId: string, photoId: string) {
  const photo = await prisma.projectPhoto.findFirst({ where: { id: photoId, projectId }, select: photoSelect });
  if (!photo) throw new ApiError("NOT_FOUND", "Photo not found.");
  return photo;
}

/**
 * Copies a photo into the live preview if one is running. Best effort: a new preview restores
 * every photo from the database, so a failure here only delays the photo until the next start.
 */
export async function syncPhotoToPreview(projectId: string, photo: { key: string; data: Uint8Array }): Promise<boolean> {
  try {
    const sandbox = await runningSandbox(projectId);
    if (!sandbox) return false;
    await putPhotosInSandbox(sandbox, [photo]);
    return true;
  } catch (e) {
    console.error("[photos] preview sync failed", e);
    return false;
  }
}

export async function removePhotoFromPreview(projectId: string, key: string): Promise<void> {
  try {
    const sandbox = await runningSandbox(projectId);
    if (sandbox) await removePhotoFromSandbox(sandbox, key);
  } catch (e) {
    console.error("[photos] preview removal failed", e);
  }
}

/** For the agent: the project's photos with their site addresses (newest first, capped). */
export async function photosForAgent(projectId: string) {
  const photos = await prisma.projectPhoto.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: PHOTO_LIMITS.maxPerProject,
    select: { key: true, label: true, contentType: true, sizeBytes: true },
  });
  return photos.map(withSiteUrl);
}

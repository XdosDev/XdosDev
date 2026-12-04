import "server-only";
import type { Sandbox } from "e2b";
import { prisma } from "@/lib/db";
import { SANDBOX } from "@/config/ai";
import { TEMPLATE_PHOTOS_BUCKET } from "@/config/photos";

/**
 * Copies owner photos into the preview sandbox's local R2 (the same storage the dev server
 * serves /api/photos/<key> from). Keys are server-generated "<uuid>.<ext>", safe in a command.
 */
const STAGING_DIR = "/tmp/xdos-photos";
const KEY_RE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export async function putPhotosInSandbox(sandbox: Sandbox, photos: { key: string; data: Uint8Array }[]): Promise<void> {
  const safe = photos.filter((p) => KEY_RE.test(p.key));
  if (safe.length === 0) return;
  await sandbox.files.write(
    safe.map((p) => ({ path: `${STAGING_DIR}/${p.key}`, data: p.data.buffer.slice(p.data.byteOffset, p.data.byteOffset + p.data.byteLength) as ArrayBuffer })),
  );
  const list = JSON.stringify(safe.map((p) => ({ key: p.key, file: `${STAGING_DIR}/${p.key}` })));
  await sandbox.files.write(`${STAGING_DIR}/bulk.json`, list);
  await sandbox.commands.run(`npx wrangler r2 bulk put ${TEMPLATE_PHOTOS_BUCKET} --filename ${STAGING_DIR}/bulk.json --local && rm -rf ${STAGING_DIR}`, {
    cwd: SANDBOX.appDir,
    timeoutMs: 120_000,
  });
}

export async function removePhotoFromSandbox(sandbox: Sandbox, key: string): Promise<void> {
  if (!KEY_RE.test(key)) return;
  await sandbox.commands.run(`npx wrangler r2 object delete ${TEMPLATE_PHOTOS_BUCKET}/${key} --local`, { cwd: SANDBOX.appDir, timeoutMs: 60_000 });
}

/** Puts every saved photo of the project into a freshly created sandbox. */
export async function restorePhotos(projectId: string, sandbox: Sandbox): Promise<void> {
  const photos = await prisma.projectPhoto.findMany({ where: { projectId }, select: { key: true, data: true } });
  await putPhotosInSandbox(sandbox, photos);
}

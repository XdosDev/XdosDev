import { prisma } from "@/lib/db";
import { ApiError, assertSameOrigin, handler, ok, parseJson, uuidParam } from "@/lib/api";
import { requireUser } from "@/lib/authz";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/session";
import { getAccessibleProject } from "@/lib/services/projects";
import {
  checkPaystackSecretKey,
  getPaymentSettings,
  paymentKeysStorageReady,
  paymentSettingsSelect,
  sealPaystackKeys,
} from "@/lib/services/payments";
import { paystackKeysSchema } from "@/lib/validation/payments";

type Ctx = { params: Promise<{ id: string }> };

/** Only the project's owner may set or remove its payment keys — not even Xdosdev admins. */
async function ownedProject(user: SessionUser, id: string) {
  const project = await getAccessibleProject(user, id);
  if (project.ownerId !== user.id) throw new ApiError("FORBIDDEN", "Only the business owner can change payment keys.");
  if (project.template !== "SHOP") throw new ApiError("VALIDATION_ERROR", "Online payment is available for online shops only.");
  return project;
}

/** GET /api/projects/:id/payments — owner or ADMIN. Key status only; the secret key is never returned. */
export const GET = handler(async (_req: Request, ctx: Ctx) => {
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await getAccessibleProject(user, uuidParam.parse((await ctx.params).id));
  const settings = await getPaymentSettings(project.id);
  return ok({
    configured: Boolean(settings),
    canSave: paymentKeysStorageReady(),
    canEdit: project.ownerId === user.id,
    settings,
  });
});

/** PUT /api/projects/:id/payments — the project's owner. Checks the key with Paystack, stores it encrypted. */
export const PUT = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await ownedProject(user, uuidParam.parse((await ctx.params).id));
  const input = await parseJson(req, paystackKeysSchema);
  const sealed = sealPaystackKeys(project.id, input);
  await checkPaystackSecretKey(input.secretKey);

  const settings = await prisma.$transaction(async (tx) => {
    const before = await tx.projectPaymentSettings.findUnique({ where: { projectId: project.id }, select: { mode: true, secretKeyLast4: true } });
    const saved = await tx.projectPaymentSettings.upsert({
      where: { projectId: project.id },
      create: { projectId: project.id, ...sealed, updatedById: user.id },
      update: { ...sealed, updatedById: user.id },
      select: paymentSettingsSelect,
    });
    await audit(
      {
        actorId: user.id,
        action: before ? "payments.keys_update" : "payments.keys_create",
        entityType: "Project",
        entityId: project.id,
        // Never the keys themselves: mode and the last 4 characters only.
        metadata: { before, after: { mode: saved.mode, secretKeyLast4: saved.secretKeyLast4 } },
      },
      req,
      tx,
    );
    return saved;
  });
  return ok({ configured: true, canSave: true, canEdit: true, settings });
});

/** DELETE /api/projects/:id/payments — the project's owner. Removes the saved keys. */
export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  assertSameOrigin(req);
  const user = await requireUser(["OWNER", "ADMIN"]);
  const project = await ownedProject(user, uuidParam.parse((await ctx.params).id));
  await prisma.$transaction(async (tx) => {
    const existing = await tx.projectPaymentSettings.findUnique({ where: { projectId: project.id }, select: { id: true, mode: true, secretKeyLast4: true } });
    if (!existing) throw new ApiError("NOT_FOUND", "No payment keys are saved for this project.");
    await tx.projectPaymentSettings.delete({ where: { id: existing.id } });
    await audit(
      { actorId: user.id, action: "payments.keys_delete", entityType: "Project", entityId: project.id, metadata: { mode: existing.mode, secretKeyLast4: existing.secretKeyLast4 } },
      req,
      tx,
    );
  });
  return ok({ configured: false, canSave: paymentKeysStorageReady(), canEdit: true, settings: null });
});

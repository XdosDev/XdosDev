import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { decryptSecret } from "@/lib/secrets";
import type { SessionUser } from "@/lib/session";
import { PUBLISH_LIMITS, WORKER_SETTINGS } from "@/config/publish";
import { ALLOW_LIVE_PAYSTACK_KEYS } from "@/lib/validation/payments";
import { CloudflareClient, CloudflareError, type WorkerBinding } from "@/lib/cloudflare/client";
import { BuildError, collectBuildOutput, sandboxBuildSource, type BuildSource } from "@/lib/publish/build-output";
import { applyRemoteMigrations } from "@/lib/publish/migrations";
import { ensureSandbox } from "@/lib/sandbox/sandbox-service";
import type { Prisma } from "@/generated/prisma/client";

/** What any API may return about a publish. */
export const deploymentSelect = {
  id: true,
  status: true,
  step: true,
  url: true,
  message: true,
  paymentsOn: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
  startedBy: { select: { phone: true } },
} as const satisfies Prisma.ProjectDeploymentSelect;

export function publishConfigured(): boolean {
  return Boolean(env().CLOUDFLARE_ACCOUNT_ID && env().CLOUDFLARE_API_TOKEN);
}

function cloudflare(): CloudflareClient {
  const e = env();
  if (!e.CLOUDFLARE_ACCOUNT_ID || !e.CLOUDFLARE_API_TOKEN) throw new ApiError("SERVICE_UNAVAILABLE", "Publishing isn't set up on Xdosdev yet. Please contact support.");
  return new CloudflareClient(e.CLOUDFLARE_ACCOUNT_ID, e.CLOUDFLARE_API_TOKEN);
}

/**
 * The name shared by a project's Worker, D1 database and R2 bucket: "xdos-<slug>-<first 8 of id>".
 * Lowercase letters, digits and hyphens, at most 63 characters (valid for all three).
 */
export function resourceNameFor(project: { id: string; slug: string }): string {
  const slug = project.slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "");
  const id = project.id.replace(/-/g, "").slice(0, 8);
  return slug ? `xdos-${slug}-${id}` : `xdos-${id}`;
}

/** Marks publishes left QUEUED/RUNNING by a crashed process as failed, so a new one can start. */
export async function failStaleDeployments(projectId: string) {
  await prisma.projectDeployment.updateMany({
    where: { projectId, status: { in: ["QUEUED", "RUNNING"] }, createdAt: { lt: new Date(Date.now() - PUBLISH_LIMITS.staleAfterMs) } },
    data: { status: "FAILED", step: null, message: "Publishing stopped unexpectedly. Please publish again.", finishedAt: new Date() },
  });
}

/** Whether a publish would turn on online payment (shop with saved test keys). */
async function paymentsWillBeOn(projectId: string, template: string) {
  if (template !== "SHOP") return false;
  const s = await prisma.projectPaymentSettings.findUnique({ where: { projectId }, select: { mode: true } });
  return Boolean(s && (s.mode === "TEST" || ALLOW_LIVE_PAYSTACK_KEYS));
}

export async function getPublishState(project: { id: string; template: string }) {
  await failStaleDeployments(project.id);
  const [hosting, latest, paymentsOn] = await Promise.all([
    prisma.projectHosting.findUnique({ where: { projectId: project.id }, select: { url: true, lastPublishedAt: true, resourceName: true } }),
    prisma.projectDeployment.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, select: deploymentSelect }),
    paymentsWillBeOn(project.id, project.template),
  ]);
  return {
    configured: publishConfigured(),
    live: Boolean(hosting?.url),
    url: hosting?.url ?? null,
    lastPublishedAt: hosting?.lastPublishedAt ?? null,
    latest,
    paymentsWillBeOn: paymentsOn,
    /** The owner adds this in Paystack → Settings → API Keys & Webhooks. */
    paystackWebhookUrl: project.template === "SHOP" && hosting?.url ? `${hosting.url}/api/paystack/webhook` : null,
  };
}

/** Creates the publish (QUEUED) after checking limits. The work itself is runPublish, run after the response. */
export async function startPublish(user: SessionUser, project: { id: string; slug: string; template: string }, req: Request) {
  if (!publishConfigured()) throw new ApiError("SERVICE_UNAVAILABLE", "Publishing isn't set up on Xdosdev yet. Please contact support.");
  await failStaleDeployments(project.id);
  const running = await prisma.agentRun.findFirst({ where: { projectId: project.id, status: "RUNNING" }, select: { id: true } });
  if (running) throw new ApiError("CONFLICT", "The AI is still working on your site. Publish when it has finished.");
  const recent = await prisma.projectDeployment.count({ where: { projectId: project.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (recent >= PUBLISH_LIMITS.maxPerProjectPerDay) {
    throw new ApiError("RATE_LIMITED", `You can publish up to ${PUBLISH_LIMITS.maxPerProjectPerDay} times a day. Please try again tomorrow.`);
  }
  const paymentsOn = await paymentsWillBeOn(project.id, project.template);
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.projectHosting.upsert({
        where: { projectId: project.id },
        create: { projectId: project.id, resourceName: resourceNameFor(project) },
        update: {},
      });
      const d = await tx.projectDeployment.create({ data: { projectId: project.id, startedById: user.id, paymentsOn, step: "Waiting to start" }, select: deploymentSelect });
      await audit({ actorId: user.id, action: "site.publish_start", entityType: "Project", entityId: project.id, metadata: { deploymentId: d.id, paymentsOn } }, req, tx);
      return d;
    });
  } catch (e) {
    // The partial unique index allows one QUEUED/RUNNING publish per project.
    if (e instanceof Error && "code" in e && (e as { code?: string }).code === "P2002") {
      throw new ApiError("CONFLICT", "Your site is already being published. It will be ready in a minute or two.");
    }
    throw e;
  }
}

export type PublishDeps = {
  cloudflare: () => Pick<
    CloudflareClient,
    "createD1" | "findD1" | "d1Query" | "createR2Bucket" | "putR2Object" | "uploadAssets" | "putWorker" | "deleteWorkerSecret" | "workersSubdomain" | "enableWorkersDev"
  >;
  buildSource: (projectId: string) => Promise<BuildSource>;
  fetchHealth: (url: string) => Promise<number>;
};

const defaultDeps: PublishDeps = {
  cloudflare,
  buildSource: async (projectId) => sandboxBuildSource((await ensureSandbox(projectId)).sandbox),
  fetchHealth: (url) =>
    fetch(url, { signal: AbortSignal.timeout(10_000), redirect: "manual" })
      .then((r) => r.status)
      .catch(() => 0),
};

/** Owner-facing message for a failure; details go to the server log only. */
function failureMessage(e: unknown): string {
  if (e instanceof BuildError) return e.message;
  if (e instanceof ApiError) return e.message;
  if (e instanceof CloudflareError) {
    if (e.has(7406) || e.has(10037) || /limit/i.test(e.message)) return "Xdosdev's hosting account has reached a limit. Our team has been told; please try again later.";
    if (e.status === 401 || e.status === 403) return "Xdosdev couldn't sign in to its hosting account. Our team has been told; please try again later.";
    if (e.message.includes("/d1/") && e.message.includes("query")) return "A database change in your site failed on the live database. Ask the AI to check the newest migration file, then publish again.";
    return "The hosting service had a problem putting your site online. Please publish again in a few minutes.";
  }
  return "Something went wrong while publishing. Please try again.";
}

/**
 * Does the publish: build in the sandbox → the project's own D1 (create + migrations) →
 * the project's own R2 bucket (copy new photos) → upload assets and Worker (with the Paystack
 * secret as a Worker secret, if set) → workers.dev address → health check.
 * Every Cloudflare resource is the project's own; nothing is shared between tenants.
 */
export async function runPublish(deploymentId: string, deps: PublishDeps = defaultDeps): Promise<void> {
  const claimed = await prisma.projectDeployment.updateMany({ where: { id: deploymentId, status: "QUEUED" }, data: { status: "RUNNING", startedAt: new Date() } });
  if (claimed.count === 0) return;
  const d = await prisma.projectDeployment.findUniqueOrThrow({
    where: { id: deploymentId },
    select: { projectId: true, paymentsOn: true, project: { select: { template: true, hosting: true } } },
  });
  const hosting = d.project.hosting!;
  const name = hosting.resourceName;
  const step = (s: string) => prisma.projectDeployment.update({ where: { id: deploymentId }, data: { step: s } });

  try {
    await step("Building your site");
    const output = await collectBuildOutput(await deps.buildSource(d.projectId));
    const cf = deps.cloudflare();

    await step("Setting up your database");
    let databaseId = hosting.d1DatabaseId;
    if (!databaseId) {
      try {
        databaseId = await cf.createD1(name);
      } catch (e) {
        // Created by an earlier publish that stopped before saving the id.
        databaseId = e instanceof CloudflareError ? await cf.findD1(name) : null;
        if (!databaseId) throw e;
      }
      await prisma.projectHosting.update({ where: { projectId: d.projectId }, data: { d1DatabaseId: databaseId } });
    }
    await applyRemoteMigrations(cf, databaseId, output.migrations);

    await step("Copying your photos");
    if (!hosting.r2BucketCreated) {
      await cf.createR2Bucket(name);
      await prisma.projectHosting.update({ where: { projectId: d.projectId }, data: { r2BucketCreated: true } });
    }
    const photos = await prisma.projectPhoto.findMany({ where: { projectId: d.projectId, publishedAt: null }, select: { id: true, key: true, contentType: true } });
    for (const p of photos) {
      // One photo's bytes at a time, to keep memory small.
      const row = await prisma.projectPhoto.findUnique({ where: { id: p.id }, select: { data: true } });
      if (!row) continue;
      await cf.putR2Object(name, p.key, row.data, p.contentType);
      await prisma.projectPhoto.update({ where: { id: p.id }, data: { publishedAt: new Date() } });
    }

    await step("Putting your site online");
    const bindings: WorkerBinding[] = [
      { type: "d1", name: "DB", id: databaseId },
      { type: "r2_bucket", name: "PHOTOS", bucket_name: name },
    ];
    let paymentsOn = false;
    if (d.project.template === "SHOP") {
      const settings = await prisma.projectPaymentSettings.findUnique({ where: { projectId: d.projectId }, select: { mode: true, secretKeyCiphertext: true } });
      if (settings && (settings.mode === "TEST" || ALLOW_LIVE_PAYSTACK_KEYS)) {
        // Decrypted only here, sent only to Cloudflare as a Worker secret; never stored or logged elsewhere.
        bindings.push({ type: "secret_text", name: "PAYSTACK_SECRET_KEY", text: decryptSecret(settings.secretKeyCiphertext, d.projectId, env().SECRETS_ENCRYPTION_KEY) });
        paymentsOn = true;
      }
    }
    const assetsJwt = await cf.uploadAssets(name, output.assets);
    await cf.putWorker({
      scriptName: name,
      mainModule: output.mainModule,
      modules: output.modules,
      assetsJwt,
      assetsConfig: { ...WORKER_SETTINGS.assets },
      bindings,
      compatibilityDate: WORKER_SETTINGS.compatibilityDate,
      compatibilityFlags: WORKER_SETTINGS.compatibilityFlags,
    });
    // Cloudflare keeps a secret across uploads, so keys removed in Xdosdev must be removed from the site too.
    if (!paymentsOn) await cf.deleteWorkerSecret(name, "PAYSTACK_SECRET_KEY");
    await cf.enableWorkersDev(name);
    const url = `https://${name}.${await cf.workersSubdomain()}.workers.dev`;

    await step("Checking your site works");
    let healthy = false;
    const until = Date.now() + PUBLISH_LIMITS.healthWaitMs;
    while (!healthy && Date.now() < until) {
      healthy = (await deps.fetchHealth(`${url}/api/health`)) === 200;
      if (!healthy) await new Promise((r) => setTimeout(r, 3_000));
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.projectHosting.update({ where: { projectId: d.projectId }, data: { url, lastPublishedAt: now } }),
      prisma.projectDeployment.update({
        where: { id: deploymentId },
        data: {
          status: "SUCCEEDED",
          step: null,
          url,
          paymentsOn,
          finishedAt: now,
          message: healthy ? null : "Your site is published. A brand-new address can take a few minutes to start answering everywhere.",
        },
      }),
      prisma.project.update({ where: { id: d.projectId }, data: { status: "PUBLISHED" } }),
      prisma.auditLog.create({ data: { action: "site.publish_succeeded", entityType: "Project", entityId: d.projectId, metadata: { deploymentId, url, paymentsOn, photosCopied: photos.length } } }),
    ]);
  } catch (e) {
    console.error("[publish] failed", deploymentId, e instanceof Error ? e.message : e);
    await prisma.$transaction([
      prisma.projectDeployment.update({ where: { id: deploymentId }, data: { status: "FAILED", step: null, message: failureMessage(e), finishedAt: new Date() } }),
      prisma.auditLog.create({ data: { action: "site.publish_failed", entityType: "Project", entityId: d.projectId, metadata: { deploymentId, reason: failureMessage(e) } } }),
    ]);
  }
}

/** Takes the site offline (deletes the Worker). Its database (orders) and photos are kept for a re-publish. */
export async function unpublish(user: SessionUser, project: { id: string }, req: Request, cf: Pick<CloudflareClient, "deleteWorker"> = cloudflare()) {
  await failStaleDeployments(project.id);
  const active = await prisma.projectDeployment.findFirst({ where: { projectId: project.id, status: { in: ["QUEUED", "RUNNING"] } }, select: { id: true } });
  if (active) throw new ApiError("CONFLICT", "Your site is being published right now. Take it offline when that has finished.");
  const hosting = await prisma.projectHosting.findUnique({ where: { projectId: project.id }, select: { url: true, resourceName: true } });
  if (!hosting?.url) throw new ApiError("NOT_FOUND", "This site isn't online.");
  await cf.deleteWorker(hosting.resourceName);
  await prisma.$transaction(async (tx) => {
    await tx.projectHosting.update({ where: { projectId: project.id }, data: { url: null } });
    await tx.project.update({ where: { id: project.id }, data: { status: "READY" } });
    await audit({ actorId: user.id, action: "site.unpublish", entityType: "Project", entityId: project.id, metadata: { url: hosting.url } }, req, tx);
  });
}

/** Removes a deleted photo from the published site's bucket (best effort; the photo is already gone from Xdosdev). */
export async function removePublishedPhoto(projectId: string, key: string, wasPublished: boolean): Promise<void> {
  if (!wasPublished || !publishConfigured()) return;
  try {
    const hosting = await prisma.projectHosting.findUnique({ where: { projectId }, select: { resourceName: true, r2BucketCreated: true } });
    if (hosting?.r2BucketCreated) await cloudflare().deleteR2Object(hosting.resourceName, key);
  } catch (e) {
    console.error("[publish] removing a published photo failed", e instanceof Error ? e.message : e);
  }
}

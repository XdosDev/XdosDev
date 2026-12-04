import "server-only";
import { Sandbox, NotFoundError, SandboxNotFoundError } from "e2b";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api";
import { SANDBOX } from "@/config/ai";
import { E2BWorkspace } from "./e2b-workspace";
import { restorePhotos } from "./photos-sync";

export type SandboxHandle = { sandbox: Sandbox; workspace: E2BWorkspace; previewUrl: string };

export function sandboxConfigured(): boolean {
  return Boolean(env().E2B_API_KEY);
}

/** The E2B template each project type's sandbox starts from. */
export function templateFor(template: "SHOP" | "SERVICES"): string {
  return template === "SHOP" ? env().E2B_TEMPLATE_SHOP : env().E2B_TEMPLATE_SERVICES;
}

const previewUrl = (host: string) => `https://${host}`;

async function connectExisting(sandboxId: string): Promise<Sandbox | null> {
  try {
    const sandbox = await Sandbox.connect(sandboxId, { apiKey: env().E2B_API_KEY, timeoutMs: SANDBOX.timeoutMs });
    if (!(await sandbox.isRunning())) return null;
    // Sandboxes from before previews were public answer the iframe with 403: replace them.
    const info = await sandbox.getInfo();
    if (info.network?.allowPublicTraffic !== true) {
      await sandbox.kill().catch(() => false);
      return null;
    }
    return sandbox;
  } catch (e) {
    if (e instanceof SandboxNotFoundError || e instanceof NotFoundError) return null;
    throw e;
  }
}

/** Starts the preview dev server in the background, logging to SANDBOX.devLogPath. */
async function startDevServer(sandbox: Sandbox) {
  await sandbox.commands.run(
    `npm run dev -- --host 0.0.0.0 --port ${SANDBOX.previewPort} --strictPort > ${SANDBOX.devLogPath} 2>&1`,
    { background: true, cwd: SANDBOX.appDir, envs: { XDOS_SANDBOX: "1" } },
  );
}

/**
 * Copies every file the agent ever changed (from the builder DB) over the fresh template,
 * then applies the project's own migrations to the sandbox's local D1.
 */
async function restoreProjectFiles(projectId: string, sandbox: Sandbox) {
  const files = await prisma.projectFile.findMany({ where: { projectId }, select: { path: true, content: true, deleted: true } });
  const writes = files.filter((f) => !f.deleted && f.content !== null).map((f) => ({ path: `${SANDBOX.appDir}/${f.path}`, data: f.content! }));
  if (writes.length) await sandbox.files.write(writes);
  for (const f of files.filter((f) => f.deleted)) {
    try {
      await sandbox.files.remove(`${SANDBOX.appDir}/${f.path}`);
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e;
    }
  }
  if (files.some((f) => !f.deleted && f.path.startsWith("migrations/"))) {
    // A broken migration shouldn't stop the preview from starting; the agent's next build reports it.
    await sandbox.commands
      .run(SANDBOX.migrateCommand, { cwd: SANDBOX.appDir, timeoutMs: SANDBOX.buildTimeoutMs })
      .catch((e) => console.error("[sandbox] restoring migrations failed", e instanceof Error ? e.message : e));
  }
}

/**
 * Returns a running sandbox for the project, reconnecting to the existing one or
 * creating a new one from the template + saved files. Only one start runs at a time
 * per project (guarded by sandboxStatus).
 */
export async function ensureSandbox(projectId: string): Promise<SandboxHandle> {
  if (!sandboxConfigured()) throw new ApiError("SERVICE_UNAVAILABLE", "Live preview isn't set up yet (E2B key missing).");
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { id: true, template: true, sandboxId: true, sandboxStatus: true },
  });

  if (project.sandboxId && project.sandboxStatus === "RUNNING") {
    const existing = await connectExisting(project.sandboxId);
    if (existing) {
      await existing.setTimeout(SANDBOX.timeoutMs);
      const host = existing.getHost(SANDBOX.previewPort);
      return { sandbox: existing, workspace: new E2BWorkspace(existing), previewUrl: previewUrl(host) };
    }
  }

  const template = templateFor(project.template);
  // Claim the start so two requests don't create two sandboxes.
  // A STARTING claim older than twice the start timeout is from a crashed process and may be taken over.
  const staleBefore = new Date(Date.now() - 2 * SANDBOX.startTimeoutMs);
  const claimed = await prisma.project.updateMany({
    where: {
      id: projectId,
      OR: [{ sandboxStatus: { not: "STARTING" } }, { sandboxStartedAt: { lt: staleBefore } }, { sandboxStartedAt: null }],
    },
    data: { sandboxStatus: "STARTING", sandboxError: null, sandboxStartedAt: new Date() },
  });
  if (claimed.count === 0) throw new ApiError("CONFLICT", "The preview is already starting. Please wait a moment.");

  let sandbox: Sandbox | null = null;
  try {
    sandbox = await Sandbox.create(template, {
      apiKey: env().E2B_API_KEY,
      timeoutMs: SANDBOX.timeoutMs,
      metadata: { projectId },
      // The preview URL is unguessable and the sandbox holds no secrets (no Paystack or builder keys),
      // so the owner's browser loads it directly; this keeps Vite's live reload working.
      network: { allowPublicTraffic: true },
      requestTimeoutMs: SANDBOX.startTimeoutMs,
    });
    await restoreProjectFiles(projectId, sandbox);
    await restorePhotos(projectId, sandbox);
    await startDevServer(sandbox);
    const host = sandbox.getHost(SANDBOX.previewPort);
    await prisma.project.update({
      where: { id: projectId },
      data: { sandboxId: sandbox.sandboxId, sandboxStatus: "RUNNING", sandboxStartedAt: new Date(), previewHost: host },
    });
    if (project.sandboxId && project.sandboxId !== sandbox.sandboxId) {
      await Sandbox.kill(project.sandboxId, { apiKey: env().E2B_API_KEY }).catch(() => false);
    }
    return { sandbox, workspace: new E2BWorkspace(sandbox), previewUrl: previewUrl(host) };
  } catch (e) {
    console.error("[sandbox] start failed", e);
    if (sandbox) await sandbox.kill().catch(() => false);
    await prisma.project.update({
      where: { id: projectId },
      data: { sandboxStatus: "ERROR", sandboxError: "The preview could not start. Please try again.", sandboxId: null, previewHost: null },
    });
    if (e instanceof ApiError) throw e;
    throw new ApiError("SERVICE_UNAVAILABLE", "The preview could not start. Please try again in a minute.");
  }
}

/**
 * The project's sandbox if one is already running, without starting a new one.
 * Used to copy a just-uploaded photo into the live preview; a new sandbox restores all photos anyway.
 */
export async function runningSandbox(projectId: string): Promise<Sandbox | null> {
  if (!sandboxConfigured()) return null;
  const p = await prisma.project.findUnique({ where: { id: projectId }, select: { sandboxId: true, sandboxStatus: true } });
  if (!p?.sandboxId || p.sandboxStatus !== "RUNNING") return null;
  return connectExisting(p.sandboxId);
}

/** Current preview state without starting anything. Marks a dead sandbox as stopped. */
export async function sandboxState(projectId: string) {
  const p = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { sandboxId: true, sandboxStatus: true, sandboxError: true, previewHost: true, sandboxStartedAt: true },
  });
  if (p.sandboxStatus === "RUNNING" && p.sandboxId && sandboxConfigured()) {
    const alive = await connectExisting(p.sandboxId);
    if (!alive) {
      await prisma.project.update({ where: { id: projectId }, data: { sandboxStatus: "NONE", sandboxId: null, previewHost: null } });
      return { status: "NONE" as const, previewUrl: null, error: null, startedAt: null };
    }
  }
  return {
    status: p.sandboxStatus,
    previewUrl: p.sandboxStatus === "RUNNING" && p.previewHost ? previewUrl(p.previewHost) : null,
    error: p.sandboxError,
    startedAt: p.sandboxStartedAt,
  };
}

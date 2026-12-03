import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import type { SessionUser } from "@/lib/session";
import { AGENT_LIMITS, CREDITS } from "@/config/ai";
import { creditBalance, spentTodayMicros } from "./credits";
import { failStaleRuns, interruptedToolResults } from "@/lib/agent/run-agent";
import { projectContextBlock } from "@/lib/agent/system-prompt";
import { sandboxConfigured } from "@/lib/sandbox/sandbox-service";

export const runSelect = {
  id: true,
  status: true,
  prompt: true,
  steps: true,
  creditsCharged: true,
  costMicros: true,
  stopReason: true,
  error: true,
  cancelRequested: true,
  startedAt: true,
  finishedAt: true,
} satisfies Prisma.AgentRunSelect;

export function aiConfigured(): boolean {
  return Boolean(env().ANTHROPIC_API_KEY) && sandboxConfigured();
}

/**
 * Creates a run for an owner prompt: checks the template, that no other run is active,
 * credits and today's spend; charges the prompt's credits; stores the prompt. The caller
 * starts the agent loop after the response is sent.
 */
export async function createRun(user: SessionUser, project: { id: string; name: string; slug: string; template: "SHOP" | "SERVICES"; description: string | null }, prompt: string, req: Request) {
  if (!aiConfigured()) throw new ApiError("SERVICE_UNAVAILABLE", "The AI builder isn't switched on yet. Xdosdev is setting it up.");
  if (project.template !== "SHOP") throw new ApiError("SERVICE_UNAVAILABLE", "Building services sites isn't available yet. Online shops can be built today.");

  await failStaleRuns(project.id);
  if ((await spentTodayMicros(user.id)) >= AGENT_LIMITS.dailySpendCapMicros) {
    throw new ApiError("RATE_LIMITED", "You've reached today's AI usage limit. You can continue tomorrow.");
  }

  const address = `${project.slug}.${env().APP_SITES_DOMAIN}`;
  try {
    return await prisma.$transaction(async (tx) => {
      const balance = await creditBalance(user.id, tx);
      if (balance < CREDITS.perPrompt) throw new ApiError("FORBIDDEN", "You've run out of credits. Top-ups arrive soon.", { reason: "NO_CREDITS" });

      const run = await tx.agentRun.create({
        data: { projectId: project.id, userId: user.id, prompt, creditsCharged: CREDITS.perPrompt },
        select: runSelect,
      });
      await tx.creditEntry.create({ data: { userId: user.id, delta: -CREDITS.perPrompt, reason: "PROMPT", runId: run.id } });
      const last = await tx.agentMessage.findFirst({ where: { projectId: project.id }, orderBy: { seq: "desc" }, select: { seq: true, role: true, content: true } });
      // If the previous run stopped mid-step, its tool calls are answered first (the API requires it).
      const repair = last ? interruptedToolResults(last.role, last.content) : [];
      await tx.agentMessage.create({
        data: {
          projectId: project.id,
          runId: run.id,
          seq: (last?.seq ?? 0) + 1,
          role: "user",
          content: [
            ...repair,
            { type: "text", text: projectContextBlock({ name: project.name, template: project.template, description: project.description, address }) },
            { type: "text", text: prompt },
          ] as Prisma.InputJsonValue,
        },
      });
      await audit({ actorId: user.id, action: "agent_run.start", entityType: "AgentRun", entityId: run.id, metadata: { projectId: project.id, credits: CREDITS.perPrompt } }, req, tx);
      return run;
    });
  } catch (e) {
    // The partial unique index allows one RUNNING run per project.
    if (e instanceof Error && "code" in e && (e as { code?: string }).code === "P2002") {
      throw new ApiError("CONFLICT", "The AI is still working on your last message. Wait for it to finish or press Stop.");
    }
    throw e;
  }
}

export async function requestCancel(user: SessionUser, projectId: string, runId: string, req: Request) {
  const res = await prisma.agentRun.updateMany({
    where: { id: runId, projectId, status: "RUNNING" },
    data: { cancelRequested: true },
  });
  if (res.count === 0) throw new ApiError("NOT_FOUND", "There's no running request to stop.");
  await audit({ actorId: user.id, action: "agent_run.cancel", entityType: "AgentRun", entityId: runId, metadata: { projectId } }, req);
}

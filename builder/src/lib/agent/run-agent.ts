import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { AGENT_LIMITS } from "@/config/ai";
import { callCostMicros, creditBalance, spentTodayMicros } from "@/lib/services/credits";
import { AGENT_TOOLS, executeTool, type FileChange } from "./tools";
import { photosForAgent } from "@/lib/services/photos";
import { SYSTEM_PROMPT } from "./system-prompt";
import type { ProjectWorkspace } from "./workspace";

type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
type BetaToolResultBlockParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;
type BetaMessageStreamParams = Anthropic.Beta.Messages.MessageCreateParamsStreaming;

/** The parts of the Anthropic client the loop uses (injected so tests can run without the API). */
export type AgentModelClient = {
  beta: { messages: { stream(params: Omit<BetaMessageStreamParams, "stream">): { finalMessage(): Promise<BetaMessage> } } };
};

export type AgentDeps = {
  client: AgentModelClient;
  model: string;
  openWorkspace: (projectId: string) => Promise<ProjectWorkspace>;
};

type FinalStatus = "SUCCEEDED" | "FAILED" | "CANCELLED" | "LIMIT_REACHED";

/** Friendly closing lines appended as the assistant's turn when the harness stops a run. */
const STOP_NOTES: Record<string, string> = {
  steps: "I've done as much as I can for one message. Send \"continue\" and I'll carry on from where I stopped.",
  promptCost: "This change was getting long, so I paused to save your credits. Send \"continue\" to keep going.",
  dailyCap: "You've reached today's AI usage limit for your account. You can continue tomorrow.",
  credits: "You've run out of credits. Top up to keep building.",
  cancelled: "Okay, I've stopped. Your site keeps the changes I'd already made.",
  refusal: "Sorry, I can't help with that request. Is there something else you'd like to change on your site?",
  maxTokens: "That reply got too long and was cut off. Could you ask for a smaller change, one step at a time?",
};

export function newAnthropicClient(): Anthropic {
  return new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 2 });
}

/**
 * Error tool_results for every tool_use in `content` (an assistant turn) — used when a run
 * stopped before answering its tool calls, so the next user turn keeps the history valid.
 */
export function interruptedToolResults(role: string, content: unknown): BetaToolResultBlockParam[] {
  if (role !== "assistant" || !Array.isArray(content)) return [];
  return (content as { type: string; id?: string }[])
    .filter((b) => b.type === "tool_use" && typeof b.id === "string")
    .map((b) => ({ type: "tool_result", tool_use_id: b.id!, is_error: true, content: "This step was interrupted before it finished." }));
}

/**
 * Rebuilds the API conversation from the append-only AgentMessage rows. If a previous
 * run stopped between a tool call and its result, an error result is appended (never
 * an edit) so the history stays valid for the API.
 */
export async function loadHistory(projectId: string, runId: string): Promise<BetaMessageParam[]> {
  const rows = await prisma.agentMessage.findMany({
    where: { projectId },
    orderBy: { seq: "asc" },
    select: { role: true, content: true, seq: true },
  });
  // Rows hold exactly what was sent to / received from the API, so they replay unchanged.
  const messages = rows.map((r) => ({ role: r.role, content: r.content }) as unknown as BetaMessageParam);

  // Repair: tool_use blocks in an assistant turn that never received results.
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]!;
    if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
    const toolIds = m.content.filter((b) => b.type === "tool_use").map((b) => (b as { id: string }).id);
    if (toolIds.length === 0) continue;
    const next = messages[i + 1];
    const answered = new Set(
      next && next.role === "user" && Array.isArray(next.content)
        ? next.content.filter((b) => b.type === "tool_result").map((b) => (b as BetaToolResultBlockParam).tool_use_id)
        : [],
    );
    const missing = toolIds.filter((id) => !answered.has(id));
    if (missing.length === 0) continue;
    if (i + 1 < messages.length) {
      // Only the newest turn can be dangling; anything else means the history is corrupt.
      throw new Error(`Conversation history for project ${projectId} has unanswered tool calls before seq ${rows[i + 1]!.seq}.`);
    }
    const repair: BetaToolResultBlockParam[] = missing.map((id) => ({
      type: "tool_result",
      tool_use_id: id,
      is_error: true,
      content: "This step was interrupted before it finished.",
    }));
    await appendMessage(projectId, runId, "user", repair);
    messages.push({ role: "user", content: repair });
  }
  return messages;
}

async function appendMessage(
  projectId: string,
  runId: string,
  role: "user" | "assistant",
  content: unknown,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const last = await tx.agentMessage.findFirst({ where: { projectId }, orderBy: { seq: "desc" }, select: { seq: true } });
  await tx.agentMessage.create({
    data: { projectId, runId, role, seq: (last?.seq ?? 0) + 1, content: content as Prisma.InputJsonValue },
  });
}

/** Drops tool_use blocks (e.g. cut off by a refusal or max_tokens) so no unanswerable call is stored. */
function withoutToolUse(content: BetaContentBlock[], fallbackText: string): unknown[] {
  const kept = content.filter((b) => b.type !== "tool_use");
  const hasText = kept.some((b) => b.type === "text" && b.text.trim());
  return hasText ? kept : [...kept, { type: "text", text: fallbackText }];
}

async function persistFileChange(projectId: string, runId: string, change: FileChange) {
  await prisma.projectFile.upsert({
    where: { projectId_path: { projectId, path: change.path } },
    create: { projectId, path: change.path, content: change.content, deleted: change.content === null, runId },
    update: { content: change.content, deleted: change.content === null, runId },
  });
}

async function finish(runId: string, status: FinalStatus, opts: { error?: string; stopReason?: string; refund?: boolean } = {}) {
  await prisma.$transaction(async (tx) => {
    const run = await tx.agentRun.update({
      where: { id: runId },
      data: { status, finishedAt: new Date(), error: opts.error ?? null, stopReason: opts.stopReason ?? null },
      select: { userId: true, projectId: true, creditsCharged: true },
    });
    if (opts.refund && run.creditsCharged > 0) {
      await tx.creditEntry.create({ data: { userId: run.userId, delta: run.creditsCharged, reason: "PROMPT_REFUND", runId } });
      await tx.agentRun.update({ where: { id: runId }, data: { creditsCharged: 0 } });
    }
    const files = await tx.projectFile.findMany({ where: { runId }, select: { path: true } });
    await tx.auditLog.create({
      data: {
        actorId: run.userId,
        action: "agent_run.finish",
        entityType: "AgentRun",
        entityId: runId,
        metadata: { projectId: run.projectId, status, stopReason: opts.stopReason ?? null, refunded: Boolean(opts.refund), filesChanged: files.map((f) => f.path) },
      },
    });
  });
}

/** Stops the run with a closing assistant message the owner can read. */
async function stopWithNote(projectId: string, runId: string, history: BetaMessageParam[], status: FinalStatus, note: string, stopReason: string) {
  if (history.at(-1)?.role !== "assistant") await appendMessage(projectId, runId, "assistant", [{ type: "text", text: note }]);
  await finish(runId, status, { stopReason });
}

function friendlyApiError(e: unknown): string {
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) return "The AI service is busy right now. Please try again in a minute.";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "The AI service isn't set up correctly. Xdosdev has been notified.";
  if (e instanceof Anthropic.BadRequestError) return "Something went wrong preparing your request. Please try again.";
  if (e instanceof Anthropic.APIConnectionError) return "Couldn't reach the AI service. Please try again.";
  return "Something went wrong while building. Please try again.";
}

/**
 * Runs the agent for one owner prompt (the run and its user message already exist).
 * Stop conditions: model finishes, owner cancels, step limit, per-prompt cost limit,
 * daily account cap, credits exhausted, refusal, or an error. Spend is checked before
 * every model call.
 */
export async function runAgent(runId: string, deps: AgentDeps): Promise<void> {
  const run = await prisma.agentRun.findUnique({
    where: { id: runId },
    select: { id: true, projectId: true, userId: true, status: true },
  });
  if (!run || run.status !== "RUNNING") return;
  const { projectId, userId } = run;

  let workspace: ProjectWorkspace;
  let history: BetaMessageParam[];
  try {
    history = await loadHistory(projectId, runId);
    workspace = await deps.openWorkspace(projectId);
  } catch (e) {
    console.error("[agent] could not start run", runId, e);
    await finish(runId, "FAILED", { error: "The preview couldn't start, so nothing was changed. Your credit was refunded. Please try again.", refund: true });
    return;
  }

  let jsonRetries = 0;
  let modelCalls = 0;

  for (;;) {
    // --- Stop checks before every model call ---
    const state = await prisma.agentRun.findUniqueOrThrow({ where: { id: runId }, select: { cancelRequested: true, steps: true, costMicros: true } });
    if (state.cancelRequested) return stopWithNote(projectId, runId, history, "CANCELLED", STOP_NOTES.cancelled!, "cancelled");
    if (state.steps >= AGENT_LIMITS.maxStepsPerPrompt) return stopWithNote(projectId, runId, history, "LIMIT_REACHED", STOP_NOTES.steps!, "max_steps");
    if (state.costMicros >= AGENT_LIMITS.maxCostPerPromptMicros) return stopWithNote(projectId, runId, history, "LIMIT_REACHED", STOP_NOTES.promptCost!, "prompt_cost_cap");
    if ((await spentTodayMicros(userId)) >= AGENT_LIMITS.dailySpendCapMicros) return stopWithNote(projectId, runId, history, "LIMIT_REACHED", STOP_NOTES.dailyCap!, "daily_cap");
    if ((await creditBalance(userId)) < 0) return stopWithNote(projectId, runId, history, "LIMIT_REACHED", STOP_NOTES.credits!, "no_credits");

    // --- Model call ---
    let message: BetaMessage;
    try {
      message = await deps.client.beta.messages
        .stream({
          model: deps.model,
          max_tokens: AGENT_LIMITS.maxTokensPerCall,
          system: SYSTEM_PROMPT,
          tools: AGENT_TOOLS,
          messages: history,
          thinking: { type: "adaptive" },
          output_config: { effort: AGENT_LIMITS.effort },
          cache_control: { type: "ephemeral" },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        })
        .finalMessage();
      jsonRetries = 0;
    } catch (e) {
      // A streamed tool input that can't be parsed (or a dropped stream) is retried; API errors are not.
      if (!(e instanceof Anthropic.APIError) && jsonRetries++ < AGENT_LIMITS.maxJsonRetries) {
        await prisma.agentRun.update({ where: { id: runId }, data: { steps: { increment: 1 } } });
        continue;
      }
      console.error("[agent] model call failed", runId, e);
      await finish(runId, "FAILED", { error: friendlyApiError(e), refund: modelCalls === 0 });
      return;
    }
    modelCalls++;

    // --- Record spend ---
    const cost = callCostMicros(message.model, message.usage) ?? callCostMicros(deps.model, message.usage);
    if (cost === null) {
      await finish(runId, "FAILED", { error: "The AI model's price isn't configured, so the run was stopped to protect your spend." });
      return;
    }
    await prisma.$transaction([
      prisma.aiCall.create({
        data: {
          runId,
          projectId,
          userId,
          model: message.model,
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
          costMicros: cost,
          stopReason: message.stop_reason,
        },
      }),
      prisma.agentRun.update({
        where: { id: runId },
        data: {
          steps: { increment: 1 },
          inputTokens: { increment: message.usage.input_tokens },
          outputTokens: { increment: message.usage.output_tokens },
          cacheReadTokens: { increment: message.usage.cache_read_input_tokens ?? 0 },
          cacheWriteTokens: { increment: message.usage.cache_creation_input_tokens ?? 0 },
          costMicros: { increment: cost },
        },
      }),
    ]);

    // --- Terminal stop reasons ---
    if (message.stop_reason === "refusal") {
      const content = withoutToolUse(message.content, STOP_NOTES.refusal!);
      await appendMessage(projectId, runId, "assistant", content);
      await finish(runId, "FAILED", { stopReason: "refusal", error: "The AI declined this request." });
      return;
    }
    const toolUses = message.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
    if (message.stop_reason === "max_tokens") {
      await appendMessage(projectId, runId, "assistant", withoutToolUse(message.content, STOP_NOTES.maxTokens!));
      await finish(runId, "FAILED", { stopReason: "max_tokens", error: "The reply was too long and was cut off." });
      return;
    }

    await appendMessage(projectId, runId, "assistant", message.content);
    history.push({ role: "assistant", content: message.content });

    if (message.stop_reason === "pause_turn") continue;
    if (toolUses.length === 0) {
      await finish(runId, "SUCCEEDED", { stopReason: message.stop_reason ?? "end_turn" });
      return;
    }

    // --- Run tools (in order: file edits then builds must see each other's effects) ---
    const results: BetaToolResultBlockParam[] = [];
    try {
      for (const tu of toolUses) {
        const outcome = await executeTool(
          tu.name,
          tu.input,
          workspace,
          (c) => persistFileChange(projectId, runId, c),
          () => photosForAgent(projectId),
        );
        results.push({ type: "tool_result", tool_use_id: tu.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
      }
    } catch (e) {
      console.error("[agent] tool execution failed", runId, e);
      const answered = new Set(results.map((r) => r.tool_use_id));
      for (const tu of toolUses) {
        if (!answered.has(tu.id)) results.push({ type: "tool_result", tool_use_id: tu.id, is_error: true, content: "The preview sandbox stopped responding." });
      }
      await appendMessage(projectId, runId, "user", results);
      await finish(runId, "FAILED", { error: "The preview stopped responding. Changes made so far are saved. Please try again." });
      return;
    }
    await appendMessage(projectId, runId, "user", results);
    history.push({ role: "user", content: results });
  }
}

/** Marks runs that stopped updating (server restart mid-run) as failed so the project isn't stuck. */
export async function failStaleRuns(projectId: string) {
  const stale = await prisma.agentRun.findMany({
    where: { projectId, status: "RUNNING", updatedAt: { lt: new Date(Date.now() - AGENT_LIMITS.staleRunMs) } },
    select: { id: true },
  });
  for (const r of stale) await finish(r.id, "FAILED", { error: "This run was interrupted. Please send your message again." });
}


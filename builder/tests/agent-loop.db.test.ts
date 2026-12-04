/**
 * Agent loop against a real (local, throwaway) PostgreSQL database with a fake model
 * client and an in-memory workspace. No Claude API or E2B calls are made.
 * Runs only when TEST_DATABASE_URL is set, e.g.
 *   TEST_DATABASE_URL=postgresql://xdos:...@localhost:5432/xdos_builder_test npm test
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type Anthropic from "@anthropic-ai/sdk";
import { MemoryWorkspace } from "./memory-workspace";

const TEST_DB = process.env.TEST_DATABASE_URL;

type Msg = Anthropic.Beta.Messages.BetaMessage;
type Block = Msg["content"][number];

function reply(content: unknown[], stop_reason: string, usage = { input_tokens: 1000, output_tokens: 200 }): Msg {
  return {
    id: `msg_${randomUUID()}`,
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-5",
    content: content as Block[],
    stop_reason,
    stop_sequence: null,
    usage: { cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...usage },
  } as unknown as Msg;
}
const text = (t: string) => ({ type: "text", text: t, citations: null });
const toolUse = (name: string, input: unknown) => ({ type: "tool_use", id: `toolu_${randomUUID().slice(0, 8)}`, name, input });

/** Fake client: returns scripted replies in order (the last one repeats) and records each request. */
function fakeClient(replies: Msg[] | ((i: number) => Msg)) {
  const requests: { messages: unknown[]; model: string }[] = [];
  const client = {
    beta: {
      messages: {
        stream(params: { messages: unknown[]; model: string }) {
          requests.push({ messages: structuredClone(params.messages), model: params.model });
          const i = requests.length - 1;
          const r = typeof replies === "function" ? replies(i) : replies[Math.min(i, replies.length - 1)]!;
          return { finalMessage: async () => r };
        },
      },
    },
  };
  return { client, requests };
}

describe.skipIf(!TEST_DB)("agent loop (database)", () => {
  // Loaded after the env is pointed at the test database.
  let prisma: typeof import("@/lib/db").prisma;
  let runAgent: typeof import("@/lib/agent/run-agent").runAgent;
  let createRun: typeof import("@/lib/services/agent-runs").createRun;
  let ensureSignupGrant: typeof import("@/lib/services/credits").ensureSignupGrant;
  let creditBalance: typeof import("@/lib/services/credits").creditBalance;

  let user: { id: string; phone: string; name: string | null; role: "OWNER" };
  let project: { id: string; name: string; slug: string; template: "SHOP"; description: string | null };
  const req = () => new Request("http://localhost/api/projects/x/runs", { headers: { "x-forwarded-for": "127.0.0.1", "user-agent": "vitest" } });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: TEST_DB,
      AUTH_SECRET: "test-secret-test-secret-test-secret-123",
      APP_ENV: "local",
      ANTHROPIC_API_KEY: "test-not-a-real-key",
      E2B_API_KEY: "test-not-a-real-key",
    });
    ({ prisma } = await import("@/lib/db"));
    ({ runAgent } = await import("@/lib/agent/run-agent"));
    ({ createRun } = await import("@/lib/services/agent-runs"));
    ({ ensureSignupGrant, creditBalance } = await import("@/lib/services/credits"));
  });

  beforeEach(async () => {
    const phone = `+23480${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
    const u = await prisma.user.create({ data: { phone }, select: { id: true, phone: true, name: true } });
    user = { ...u, role: "OWNER" };
    await ensureSignupGrant(user.id);
    const slug = `t-${randomUUID().slice(0, 12)}`;
    project = await prisma.project.create({
      data: { ownerId: user.id, name: "Ada Fabrics", slug, template: "SHOP", description: "Ankara fabrics in Lagos" },
      select: { id: true, name: true, slug: true, template: true, description: true },
    }) as typeof project;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  const deps = (client: unknown, ws = new MemoryWorkspace({ "src/App.tsx": "export default function App() { return null }" })) => ({
    client: client as never,
    model: "claude-sonnet-5-5",
    openWorkspace: async () => ws,
  });

  it("createRun charges a credit and stores the prompt with the project context", async () => {
    const run = await createRun(user, project, "Add my products", req());
    expect(run.status).toBe("RUNNING");
    expect(await creditBalance(user.id)).toBe(29);
    const msgs = await prisma.agentMessage.findMany({ where: { projectId: project.id } });
    expect(msgs).toHaveLength(1);
    expect(JSON.stringify(msgs[0]!.content)).toContain("Ada Fabrics");
    await expect(createRun(user, project, "Again", req())).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("createRun accepts a services project and tells the agent its type", async () => {
    const services = await prisma.project.create({
      data: { ownerId: user.id, name: "Grace Clinic", slug: `t-${randomUUID().slice(0, 12)}`, template: "SERVICES", description: null },
      select: { id: true, name: true, slug: true, template: true, description: true },
    });
    const run = await createRun(user, services, "Add our opening hours", req());
    expect(run.status).toBe("RUNNING");
    const msg = await prisma.agentMessage.findFirstOrThrow({ where: { projectId: services.id } });
    expect(JSON.stringify(msg.content)).toContain("services business");
  });

  it("runs tools, saves changed files and finishes", async () => {
    const run = await createRun(user, project, "Change the title", req());
    const ws = new MemoryWorkspace({ "src/App.tsx": "<h1>Old</h1>" });
    const { client, requests } = fakeClient([
      reply([toolUse("edit_file", { path: "src/App.tsx", old_text: "Old", new_text: "Ada Fabrics" })], "tool_use"),
      reply([toolUse("run_build", {})], "tool_use"),
      reply([text("Your title now says Ada Fabrics.")], "end_turn"),
    ]);
    await runAgent(run.id, deps(client, ws));

    const done = await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(done).toMatchObject({ status: "SUCCEEDED", steps: 3, stopReason: "end_turn" });
    expect(done.costMicros).toBe(3 * (1000 * 2 + 200 * 10));
    expect(ws.files.get("src/App.tsx")).toBe("<h1>Ada Fabrics</h1>");
    expect(ws.builds).toBe(1);
    const file = await prisma.projectFile.findUniqueOrThrow({ where: { projectId_path: { projectId: project.id, path: "src/App.tsx" } } });
    expect(file.content).toBe("<h1>Ada Fabrics</h1>");
    expect(await prisma.aiCall.count({ where: { runId: run.id } })).toBe(3);
    // Each request replays the whole append-only history: user, then assistant/tool_result pairs.
    expect(requests.map((r) => r.messages.length)).toEqual([1, 3, 5]);
    expect(await prisma.auditLog.count({ where: { entityId: run.id, action: "agent_run.finish" } })).toBe(1);
  });

  it("stops at the step limit with a note", async () => {
    const run = await createRun(user, project, "Loop forever", req());
    const { client, requests } = fakeClient(() => reply([toolUse("list_files", {})], "tool_use", { input_tokens: 10, output_tokens: 10 }));
    await runAgent(run.id, deps(client));
    const done = await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(done).toMatchObject({ status: "LIMIT_REACHED", stopReason: "max_steps", steps: 25 });
    expect(requests).toHaveLength(25);
    const last = await prisma.agentMessage.findFirstOrThrow({ where: { projectId: project.id }, orderBy: { seq: "desc" } });
    expect(last.role).toBe("assistant");
    expect(JSON.stringify(last.content)).toContain("continue");
  });

  it("honours a cancel request before the next model call", async () => {
    const run = await createRun(user, project, "Do something", req());
    await prisma.agentRun.update({ where: { id: run.id }, data: { cancelRequested: true } });
    const { client, requests } = fakeClient([reply([text("never")], "end_turn")]);
    await runAgent(run.id, deps(client));
    expect(requests).toHaveLength(0);
    expect((await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("CANCELLED");
  });

  it("stops when today's spend cap is reached", async () => {
    const run = await createRun(user, project, "Big job", req());
    await prisma.aiCall.create({
      data: { userId: user.id, model: "claude-sonnet-5-5", inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicros: 5_000_000 },
    });
    const { client, requests } = fakeClient([reply([text("never")], "end_turn")]);
    await runAgent(run.id, deps(client));
    expect(requests).toHaveLength(0);
    expect(await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({ status: "LIMIT_REACHED", stopReason: "daily_cap" });
  });

  it("stores a refusal without dangling tool calls", async () => {
    const run = await createRun(user, project, "Something bad", req());
    const { client } = fakeClient([reply([text(""), toolUse("write_file", { path: "src/x.ts" })], "refusal")]);
    await runAgent(run.id, deps(client));
    expect(await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({ status: "FAILED", stopReason: "refusal" });
    const last = await prisma.agentMessage.findFirstOrThrow({ where: { projectId: project.id }, orderBy: { seq: "desc" } });
    expect(JSON.stringify(last.content)).not.toContain("tool_use");
  });

  it("refunds the credit when the sandbox can't start", async () => {
    const run = await createRun(user, project, "Build it", req());
    const { client } = fakeClient([reply([text("never")], "end_turn")]);
    await runAgent(run.id, { client: client as never, model: "claude-sonnet-5-5", openWorkspace: async () => { throw new Error("sandbox down"); } });
    expect(await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({ status: "FAILED", creditsCharged: 0 });
    expect(await creditBalance(user.id)).toBe(30);
  });

  it("answers tool calls left by a crashed run in the next prompt", async () => {
    const first = await createRun(user, project, "First", req());
    const dangling = toolUse("run_build", {});
    await prisma.agentMessage.create({ data: { projectId: project.id, runId: first.id, seq: 2, role: "assistant", content: [dangling] as never } });
    await prisma.agentRun.update({ where: { id: first.id }, data: { status: "FAILED", finishedAt: new Date() } });

    const second = await createRun(user, project, "Second", req());
    const { client, requests } = fakeClient([reply([text("Done.")], "end_turn")]);
    await runAgent(second.id, deps(client));
    expect((await prisma.agentRun.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("SUCCEEDED");
    const sent = requests[0]!.messages as { role: string; content: { type: string; tool_use_id?: string }[] }[];
    expect(sent[2]!.role).toBe("user");
    expect(sent[2]!.content[0]).toMatchObject({ type: "tool_result", tool_use_id: dangling.id });
  });

  it("accepts prompts for services projects too", async () => {
    const svc = (await prisma.project.create({
      data: { ownerId: user.id, name: "Grace Clinic", slug: `t-${randomUUID().slice(0, 12)}`, template: "SERVICES" },
      select: { id: true, name: true, slug: true, template: true, description: true },
    })) as unknown as typeof project;
    const run = await createRun(user, svc, "Add our opening hours", req());
    expect(run.status).toBe("RUNNING");
  });
});

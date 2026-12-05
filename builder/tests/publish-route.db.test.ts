/**
 * Publishing against a real (local, throwaway) PostgreSQL database. Runs only when TEST_DATABASE_URL is set.
 * Cloudflare and the sandbox are replaced by recording fakes; nothing leaves this machine.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "@/lib/session";
import type { PublishDeps } from "@/lib/services/publish";
import type { BuildSource } from "@/lib/publish/build-output";

const TEST_DB = process.env.TEST_DATABASE_URL;
let currentUser: SessionUser | null = null;
vi.mock("@/lib/session", () => ({ getSessionUser: async () => currentUser }));
// Keep `after()` callbacks without running them: the real publish would call Cloudflare.
const afterTasks: (() => unknown)[] = [];
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void afterTasks.push(fn) }));
vi.mock("@/lib/sandbox/sandbox-service", () => ({
  ensureSandbox: async () => {
    throw new Error("no sandbox in tests");
  },
  runningSandbox: async () => null,
}));

const enc = (s: string) => new TextEncoder().encode(s);
const ENC_KEY = "a".repeat(64);

function buildSource(opts: { buildExit?: number } = {}): BuildSource {
  const files: Record<string, string> = {
    "dist/client/index.html": "<html></html>",
    "dist/site/wrangler.json": JSON.stringify({ main: "index.js" }),
    "dist/site/index.js": "export default {}",
    "migrations/0001_products.sql": "CREATE TABLE products (id TEXT);",
  };
  return {
    async run(cmd) {
      if (cmd.includes("npm run build")) return { exitCode: opts.buildExit ?? 0, output: "" };
      if (cmd.startsWith("find dist/client")) return { exitCode: 0, output: "index.html\t13\n--\ndist/site\n--\n0001_products.sql\n" };
      return { exitCode: 0, output: "index.js\t17\n" };
    },
    readBytes: async (p) => enc(files[p]!),
  };
}

function fakeCloudflare() {
  const calls: { op: string; args: unknown[] }[] = [];
  const rec =
    (op: string, ret: unknown = undefined) =>
    async (...args: unknown[]) => {
      calls.push({ op, args });
      return ret;
    };
  const cf = {
    createD1: rec("createD1", "d1-uuid-1"),
    findD1: rec("findD1", null),
    d1Query: rec("d1Query", []),
    createR2Bucket: rec("createR2Bucket"),
    putR2Object: rec("putR2Object"),
    uploadAssets: rec("uploadAssets", "assets-jwt"),
    putWorker: rec("putWorker"),
    deleteWorkerSecret: rec("deleteWorkerSecret"),
    workersSubdomain: rec("workersSubdomain", "xdos-test"),
    enableWorkersDev: rec("enableWorkersDev"),
  };
  return { cf, calls };
}

describe.skipIf(!TEST_DB)("publishing (database)", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let route: typeof import("@/app/api/projects/[id]/publish/route");
  let history: typeof import("@/app/api/projects/[id]/deployments/route");
  let exportRoute: typeof import("@/app/api/projects/[id]/deployments/export/route");
  let svc: typeof import("@/lib/services/publish");
  let encryptSecret: typeof import("@/lib/secrets").encryptSecret;
  let owner: SessionUser;
  let other: SessionUser;
  let project: { id: string; slug: string };

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: TEST_DB,
      AUTH_SECRET: "test-secret-test-secret-test-secret-123",
      APP_ENV: "local",
      CLOUDFLARE_ACCOUNT_ID: "test-account",
      CLOUDFLARE_API_TOKEN: "test-token-not-real",
      SECRETS_ENCRYPTION_KEY: ENC_KEY,
    });
    ({ prisma } = await import("@/lib/db"));
    route = await import("@/app/api/projects/[id]/publish/route");
    history = await import("@/app/api/projects/[id]/deployments/route");
    exportRoute = await import("@/app/api/projects/[id]/deployments/export/route");
    svc = await import("@/lib/services/publish");
    ({ encryptSecret } = await import("@/lib/secrets"));
  });

  const mkUser = async (): Promise<SessionUser> =>
    prisma.user.create({ data: { phone: `+23483${Math.floor(10_000_000 + Math.random() * 89_999_999)}` }, select: { id: true, phone: true, name: true, role: true } });

  beforeEach(async () => {
    owner = await mkUser();
    other = await mkUser();
    project = await prisma.project.create({ data: { ownerId: owner.id, name: "Ada Fabrics", slug: `ada-${randomUUID().slice(0, 8)}`, template: "SHOP" }, select: { id: true, slug: true } });
    afterTasks.length = 0;
    currentUser = owner;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  const headers = { host: "localhost:3000", origin: "http://localhost:3000", "x-forwarded-for": "10.0.0.3" };
  const url = (s = "/publish") => `http://localhost:3000/api/projects/${project.id}${s}`;
  const ctx = () => ({ params: Promise.resolve({ id: project.id }) });
  const post = () => route.POST(new Request(url(), { method: "POST", headers }), ctx());
  const deps = (cf: ReturnType<typeof fakeCloudflare>["cf"], src = buildSource()): PublishDeps => ({
    cloudflare: () => cf as unknown as ReturnType<PublishDeps["cloudflare"]>,
    buildSource: async () => src,
    fetchHealth: async () => 200,
  });

  it("requires sign-in and hides other owners' projects", async () => {
    currentUser = null;
    expect((await route.GET(new Request(url()), ctx())).status).toBe(401);
    currentUser = other;
    expect((await route.GET(new Request(url()), ctx())).status).toBe(404);
    expect((await post()).status).toBe(404);
  });

  it("refuses a publish from another site (CSRF)", async () => {
    const res = await route.POST(new Request(url(), { method: "POST", headers: { ...headers, origin: "https://evil.example" } }), ctx());
    expect(res.status).toBe(403);
  });

  it("starts one publish at a time, audited, and runs the work after responding", async () => {
    const res = await post();
    expect(res.status).toBe(202);
    const { data } = await res.json();
    expect(data).toMatchObject({ status: "QUEUED", paymentsOn: false });
    expect(afterTasks).toHaveLength(1);
    expect(await prisma.auditLog.count({ where: { action: "site.publish_start", entityId: project.id, actorId: owner.id, ip: "10.0.0.3" } })).toBe(1);
    const hosting = await prisma.projectHosting.findUniqueOrThrow({ where: { projectId: project.id } });
    expect(hosting.resourceName).toMatch(new RegExp(`^xdos-${project.slug}-[0-9a-f]{8}$`));

    const again = await post();
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe("CONFLICT");
  });

  it("publishes: own D1 + migrations, own R2 bucket + photos, worker with the Paystack secret, live URL", async () => {
    await prisma.projectPaymentSettings.create({
      data: { projectId: project.id, mode: "TEST", publicKey: "pk_test_abc", secretKeyCiphertext: encryptSecret("sk_test_owner_key_123", project.id, ENC_KEY), secretKeyLast4: "_123" },
    });
    const photo = await prisma.projectPhoto.create({
      data: { projectId: project.id, key: `${randomUUID()}.png`, contentType: "image/png", sizeBytes: 3, label: "Tote", data: new Uint8Array([1, 2, 3]) },
    });
    const { data } = await (await post()).json();
    expect(data.paymentsOn).toBe(true);
    const { cf, calls } = fakeCloudflare();
    await svc.runPublish(data.id, deps(cf));

    const d = await prisma.projectDeployment.findUniqueOrThrow({ where: { id: data.id } });
    const hosting = await prisma.projectHosting.findUniqueOrThrow({ where: { projectId: project.id } });
    const name = hosting.resourceName;
    expect(d).toMatchObject({ status: "SUCCEEDED", url: `https://${name}.xdos-test.workers.dev`, paymentsOn: true, message: null });
    expect(hosting).toMatchObject({ d1DatabaseId: "d1-uuid-1", r2BucketCreated: true, url: d.url });
    expect((await prisma.project.findUniqueOrThrow({ where: { id: project.id } })).status).toBe("PUBLISHED");
    expect((await prisma.projectPhoto.findUniqueOrThrow({ where: { id: photo.id } })).publishedAt).not.toBeNull();

    expect(calls.find((c) => c.op === "createD1")!.args).toEqual([name]);
    expect(calls.some((c) => c.op === "d1Query" && String(c.args[1]).includes("INSERT INTO d1_migrations (name) VALUES ('0001_products.sql')"))).toBe(true);
    expect(calls.find((c) => c.op === "createR2Bucket")!.args).toEqual([name]);
    expect(calls.find((c) => c.op === "putR2Object")!.args.slice(0, 2)).toEqual([name, photo.key]);
    const worker = calls.find((c) => c.op === "putWorker")!.args[0] as { scriptName: string; bindings: unknown[] };
    expect(worker.scriptName).toBe(name);
    expect(worker.bindings).toEqual([
      { type: "d1", name: "DB", id: "d1-uuid-1" },
      { type: "r2_bucket", name: "PHOTOS", bucket_name: name },
      { type: "secret_text", name: "PAYSTACK_SECRET_KEY", text: "sk_test_owner_key_123" },
    ]);
    // The plaintext key is never stored on the deployment or in the audit log.
    const audits = await prisma.auditLog.findMany({ where: { entityId: project.id } });
    expect(JSON.stringify(audits)).not.toContain("sk_test_owner_key_123");
    expect(JSON.stringify(d)).not.toContain("sk_test_owner_key_123");
    expect(calls.map((c) => c.op)).not.toContain("deleteWorkerSecret");

    // A second publish reuses the resources and doesn't copy the photo again.
    const second = (await (await post()).json()).data;
    const again = fakeCloudflare();
    await svc.runPublish(second.id, deps(again.cf));
    expect(again.calls.map((c) => c.op)).not.toContain("createD1");
    expect(again.calls.map((c) => c.op)).not.toContain("createR2Bucket");
    expect(again.calls.map((c) => c.op)).not.toContain("putR2Object");
  });

  it("leaves payment off when no keys are saved", async () => {
    const { data } = await (await post()).json();
    const { cf, calls } = fakeCloudflare();
    await svc.runPublish(data.id, deps(cf));
    const worker = calls.find((c) => c.op === "putWorker")!.args[0] as { bindings: { type: string }[] };
    expect(worker.bindings.map((b) => b.type)).toEqual(["d1", "r2_bucket"]);
    // A secret left from an earlier publish (or set by hand) is removed.
    expect(calls.find((c) => c.op === "deleteWorkerSecret")!.args.slice(1)).toEqual(["PAYSTACK_SECRET_KEY"]);
  });

  it("fails with a plain reason when the build fails, and touches no hosting", async () => {
    const { data } = await (await post()).json();
    const { cf, calls } = fakeCloudflare();
    await svc.runPublish(data.id, deps(cf, buildSource({ buildExit: 1 })));
    const d = await prisma.projectDeployment.findUniqueOrThrow({ where: { id: data.id } });
    expect(d.status).toBe("FAILED");
    expect(d.message).toMatch(/didn't build/);
    expect(calls).toHaveLength(0);
    expect(await prisma.auditLog.count({ where: { action: "site.publish_failed", entityId: project.id } })).toBe(1);
    // The failed publish no longer blocks a new one.
    expect((await post()).status).toBe(202);
  });

  it("refuses to publish while the AI is working, and after the daily limit", async () => {
    const run = await prisma.agentRun.create({ data: { projectId: project.id, userId: owner.id, prompt: "x", status: "RUNNING" } });
    expect((await post()).status).toBe(409);
    await prisma.agentRun.update({ where: { id: run.id }, data: { status: "SUCCEEDED" } });
    await prisma.projectDeployment.createMany({ data: Array.from({ length: 20 }, () => ({ projectId: project.id, status: "FAILED" as const })) });
    const res = await post();
    expect(res.status).toBe(429);
  });

  it("marks a publish left running by a crashed process as failed", async () => {
    await prisma.projectDeployment.create({ data: { projectId: project.id, status: "RUNNING", createdAt: new Date(Date.now() - 60 * 60_000) } });
    expect((await post()).status).toBe(202);
  });

  it("lists the history paginated, exports CSV, and shows state", async () => {
    await prisma.projectDeployment.createMany({ data: Array.from({ length: 3 }, (_, i) => ({ projectId: project.id, status: "FAILED" as const, message: `try ${i}` })) });
    const list = await (await history.GET(new Request(`${url("/deployments")}?page=1&pageSize=2`), ctx())).json();
    expect(list.data).toHaveLength(2);
    expect(list.meta).toMatchObject({ total: 3, totalPages: 2 });
    const csv = await exportRoute.GET(new Request(url("/deployments/export"), { headers }), ctx());
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect((await csv.text()).split("\n")[0]).toContain("Started");
    const state = (await (await route.GET(new Request(url()), ctx())).json()).data;
    expect(state).toMatchObject({ configured: true, live: false, url: null, paymentsWillBeOn: false });
  });

  it("takes the site offline, keeping its data, and is audited", async () => {
    const { data } = await (await post()).json();
    await svc.runPublish(data.id, deps(fakeCloudflare().cf));
    const deleted: string[] = [];
    const res = await svc.unpublish(owner, project, new Request(url(), { method: "DELETE", headers }), { deleteWorker: async (n: string) => void deleted.push(n) });
    expect(res).toBeUndefined();
    const hosting = await prisma.projectHosting.findUniqueOrThrow({ where: { projectId: project.id } });
    expect(deleted).toEqual([hosting.resourceName]);
    expect(hosting).toMatchObject({ url: null, d1DatabaseId: "d1-uuid-1", r2BucketCreated: true });
    expect(await prisma.auditLog.count({ where: { action: "site.unpublish", entityId: project.id } })).toBe(1);
    await expect(svc.unpublish(owner, project, new Request(url(), { method: "DELETE", headers }), { deleteWorker: async () => {} })).rejects.toThrow(/isn't online/);
  });

  it("names resources safely", () => {
    expect(svc.resourceNameFor({ id: "12345678-aaaa-bbbb-cccc-dddddddddddd", slug: "Mama's--Kitchen!!" })).toBe("xdos-mama-s-kitchen-12345678");
    expect(svc.resourceNameFor({ id: "12345678-aaaa-bbbb-cccc-dddddddddddd", slug: "x".repeat(80) }).length).toBeLessThanOrEqual(63);
  });
});

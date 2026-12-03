/**
 * Payments API route against a real (local, throwaway) PostgreSQL database.
 * Runs only when TEST_DATABASE_URL is set. Paystack is replaced by a stubbed fetch.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import type { SessionUser } from "@/lib/session";

const TEST_DB = process.env.TEST_DATABASE_URL;
let currentUser: SessionUser | null = null;
vi.mock("@/lib/session", () => ({ getSessionUser: async () => currentUser }));

const SK = "sk_test_" + "c3".repeat(20);
const PK = "pk_test_" + "d4".repeat(20);
const ENC_KEY = randomBytes(32).toString("hex");

describe.skipIf(!TEST_DB)("payments API (database)", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let route: typeof import("@/app/api/projects/[id]/payments/route");
  let decryptSecret: typeof import("@/lib/secrets").decryptSecret;
  let owner: SessionUser;
  let other: SessionUser;
  let admin: SessionUser;
  let projectId: string;
  const paystackCalls: string[] = [];

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: TEST_DB,
      AUTH_SECRET: "test-secret-test-secret-test-secret-123",
      APP_ENV: "local",
      SECRETS_ENCRYPTION_KEY: ENC_KEY,
    });
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      paystackCalls.push(`${url} ${new Headers(init?.headers).get("authorization")}`);
      return new Response("{}", { status: new Headers(init?.headers).get("authorization") === `Bearer ${SK}` ? 200 : 401 });
    });
    ({ prisma } = await import("@/lib/db"));
    route = await import("@/app/api/projects/[id]/payments/route");
    ({ decryptSecret } = await import("@/lib/secrets"));
  });

  const mkUser = async (role: "OWNER" | "ADMIN"): Promise<SessionUser> => {
    const phone = `+23481${Math.floor(10_000_000 + Math.random() * 89_999_999)}`;
    const u = await prisma.user.create({ data: { phone, role }, select: { id: true, phone: true, name: true, role: true } });
    return u;
  };

  beforeEach(async () => {
    owner = await mkUser("OWNER");
    other = await mkUser("OWNER");
    admin = await mkUser("ADMIN");
    const p = await prisma.project.create({
      data: { ownerId: owner.id, name: "Ada Fabrics", slug: `t-${randomUUID().slice(0, 12)}`, template: "SHOP" },
      select: { id: true },
    });
    projectId = p.id;
    paystackCalls.length = 0;
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await prisma?.$disconnect();
  });

  const ctx = () => ({ params: Promise.resolve({ id: projectId }) });
  const req = (method: string, body?: unknown) =>
    new Request(`http://localhost:3000/api/projects/${projectId}/payments`, {
      method,
      headers: { host: "localhost:3000", origin: "http://localhost:3000", "content-type": "application/json", "x-forwarded-for": "10.0.0.1" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it("requires sign-in", async () => {
    currentUser = null;
    expect((await route.GET(req("GET"), ctx())).status).toBe(401);
  });

  it("hides other owners' projects", async () => {
    currentUser = other;
    expect((await route.GET(req("GET"), ctx())).status).toBe(404);
    expect((await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx())).status).toBe(404);
  });

  it("saves keys encrypted, never returns the secret, and audits without it", async () => {
    currentUser = owner;
    const res = await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx());
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain(SK);
    expect(JSON.parse(text).data.settings).toMatchObject({ mode: "TEST", publicKey: PK, secretKeyLast4: SK.slice(-4) });

    const row = await prisma.projectPaymentSettings.findUniqueOrThrow({ where: { projectId } });
    expect(row.secretKeyCiphertext).not.toContain(SK);
    expect(decryptSecret(row.secretKeyCiphertext, projectId, ENC_KEY)).toBe(SK);

    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: projectId, action: "payments.keys_create" } });
    expect(log.actorId).toBe(owner.id);
    expect(log.ip).toBe("10.0.0.1");
    expect(JSON.stringify(log.metadata)).not.toContain(SK);

    expect(paystackCalls).toHaveLength(1);
    expect(paystackCalls[0]).toContain("https://api.paystack.co/");

    const get = await (await route.GET(req("GET"), ctx())).text();
    expect(get).not.toContain(SK);
    expect(JSON.parse(get).data).toMatchObject({ configured: true, canEdit: true });
  });

  it("rejects a key Paystack doesn't accept and saves nothing", async () => {
    currentUser = owner;
    const bad = "sk_test_" + "e5".repeat(20);
    const res = await route.PUT(req("PUT", { publicKey: PK, secretKey: bad }), ctx());
    expect(res.status).toBe(400);
    expect(await prisma.projectPaymentSettings.count({ where: { projectId } })).toBe(0);
  });

  it("lets an admin view status but not change keys", async () => {
    currentUser = owner;
    await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx());
    currentUser = admin;
    const get = await route.GET(req("GET"), ctx());
    expect(get.status).toBe(200);
    expect((await get.json()).data.canEdit).toBe(false);
    expect((await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx())).status).toBe(403);
    expect((await route.DELETE(req("DELETE"), ctx())).status).toBe(403);
  });

  it("removes keys with an audit entry", async () => {
    currentUser = owner;
    await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx());
    expect((await route.DELETE(req("DELETE"), ctx())).status).toBe(200);
    expect(await prisma.projectPaymentSettings.count({ where: { projectId } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { entityId: projectId, action: "payments.keys_delete" } })).toBe(1);
    expect((await route.DELETE(req("DELETE"), ctx())).status).toBe(404);
  });

  it("refuses cross-site requests", async () => {
    currentUser = owner;
    const r = new Request(`http://localhost:3000/api/projects/${projectId}/payments`, {
      method: "PUT",
      headers: { host: "localhost:3000", origin: "https://evil.example", "content-type": "application/json" },
      body: JSON.stringify({ publicKey: PK, secretKey: SK }),
    });
    expect((await route.PUT(r, ctx())).status).toBe(403);
  });

  it("refuses payment keys for a services project", async () => {
    currentUser = owner;
    await prisma.project.update({ where: { id: projectId }, data: { template: "SERVICES" } });
    const res = await route.PUT(req("PUT", { publicKey: PK, secretKey: SK }), ctx());
    expect(res.status).toBe(400);
    expect(await prisma.projectPaymentSettings.count({ where: { projectId } })).toBe(0);
    expect(paystackCalls).toHaveLength(0);
  });
});

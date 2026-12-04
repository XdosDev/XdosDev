/**
 * Photos API routes against a real (local, throwaway) PostgreSQL database.
 * Runs only when TEST_DATABASE_URL is set. The E2B sandbox is replaced by a recording fake.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "@/lib/session";

const TEST_DB = process.env.TEST_DATABASE_URL;
let currentUser: SessionUser | null = null;
vi.mock("@/lib/session", () => ({ getSessionUser: async () => currentUser }));

// `after()` needs a Next.js request scope; in tests run the callback straight away and keep its promise.
const afterTasks: Promise<unknown>[] = [];
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => afterTasks.push(Promise.resolve().then(fn)) }));

const sandboxCalls: string[] = [];
const fakeSandbox = {
  files: { write: async (p: unknown) => void sandboxCalls.push(`write ${Array.isArray(p) ? p.map((x: { path: string }) => x.path).join(",") : p}`) },
  commands: { run: async (cmd: string) => void sandboxCalls.push(`run ${cmd}`) },
};
let previewRunning = true;
vi.mock("@/lib/sandbox/sandbox-service", () => ({ runningSandbox: async () => (previewRunning ? fakeSandbox : null) }));

const PNG: Uint8Array<ArrayBuffer> = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

describe.skipIf(!TEST_DB)("photos API (database)", () => {
  let prisma: typeof import("@/lib/db").prisma;
  let list: typeof import("@/app/api/projects/[id]/photos/route");
  let one: typeof import("@/app/api/projects/[id]/photos/[photoId]/route");
  let file: typeof import("@/app/api/projects/[id]/photos/[photoId]/file/route");
  let exportRoute: typeof import("@/app/api/projects/[id]/photos/export/route");
  let photosForAgent: typeof import("@/lib/services/photos").photosForAgent;
  let owner: SessionUser;
  let other: SessionUser;
  let projectId: string;

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: TEST_DB, AUTH_SECRET: "test-secret-test-secret-test-secret-123", APP_ENV: "local" });
    ({ prisma } = await import("@/lib/db"));
    list = await import("@/app/api/projects/[id]/photos/route");
    one = await import("@/app/api/projects/[id]/photos/[photoId]/route");
    file = await import("@/app/api/projects/[id]/photos/[photoId]/file/route");
    exportRoute = await import("@/app/api/projects/[id]/photos/export/route");
    ({ photosForAgent } = await import("@/lib/services/photos"));
  });

  const mkUser = async (): Promise<SessionUser> =>
    prisma.user.create({ data: { phone: `+23482${Math.floor(10_000_000 + Math.random() * 89_999_999)}` }, select: { id: true, phone: true, name: true, role: true } });

  beforeEach(async () => {
    owner = await mkUser();
    other = await mkUser();
    projectId = (await prisma.project.create({ data: { ownerId: owner.id, name: "Ada Fabrics", slug: `t-${randomUUID().slice(0, 12)}`, template: "SHOP" }, select: { id: true } })).id;
    sandboxCalls.length = 0;
    afterTasks.length = 0;
    previewRunning = true;
    currentUser = owner;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  const headers = { host: "localhost:3000", origin: "http://localhost:3000", "x-forwarded-for": "10.0.0.2" };
  const url = (suffix = "") => `http://localhost:3000/api/projects/${projectId}/photos${suffix}`;
  const ctx = () => ({ params: Promise.resolve({ id: projectId }) });
  const photoCtx = (photoId: string) => ({ params: Promise.resolve({ id: projectId, photoId }) });
  const upload = (data: Uint8Array<ArrayBuffer>, label = "Red Ankara tote", name = "tote.png") => {
    const form = new FormData();
    form.set("file", new File([data], name, { type: "image/png" }));
    form.set("label", label);
    return list.POST(new Request(url(), { method: "POST", headers, body: form }), ctx());
  };

  it("uploads a photo, stores it, audits, and copies it into the running preview", async () => {
    const res = await upload(PNG);
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({ label: "Red Ankara tote", contentType: "image/png", sizeBytes: PNG.length });
    expect(data.key).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(data.siteUrl).toBe(`/api/photos/${data.key}`);
    expect(data).not.toHaveProperty("data");

    const row = await prisma.projectPhoto.findUniqueOrThrow({ where: { id: data.id } });
    expect(new Uint8Array(row.data)).toEqual(PNG);
    expect(await prisma.auditLog.count({ where: { entityId: data.id, action: "photo.create", actorId: owner.id, ip: "10.0.0.2" } })).toBe(1);

    await Promise.all(afterTasks);
    expect(sandboxCalls.some((c) => c.includes(`/tmp/xdos-photos/${data.key}`))).toBe(true);
    expect(sandboxCalls.some((c) => c.startsWith("run npx wrangler r2 bulk put xdosdev-template-photos") && c.includes("--local"))).toBe(true);
  });

  it("still saves the photo when no preview is running", async () => {
    previewRunning = false;
    expect((await upload(PNG)).status).toBe(201);
    await Promise.all(afterTasks);
    expect(sandboxCalls).toEqual([]);
  });

  it("refuses files that aren't JPEG/PNG/WebP, whatever they're called", async () => {
    const svg = new Uint8Array(new TextEncoder().encode("<svg><script>alert(1)</script></svg>"));
    const res = await upload(svg, "Logo", "logo.png");
    expect(res.status).toBe(400);
    expect((await res.json()).error.details.fieldErrors.file).toBeDefined();
    expect(await prisma.projectPhoto.count({ where: { projectId } })).toBe(0);
  });

  it("refuses photos over 2 MB and missing descriptions", async () => {
    const big: Uint8Array<ArrayBuffer> = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG);
    expect((await upload(big)).status).toBe(400);
    expect((await upload(PNG, " ")).status).toBe(400);
  });

  it("hides photos from other owners", async () => {
    const { data } = await (await upload(PNG)).json();
    currentUser = other;
    expect((await list.GET(new Request(url()), ctx())).status).toBe(404);
    expect((await file.GET(new Request(url(`/${data.id}/file`)), photoCtx(data.id))).status).toBe(404);
    expect((await one.DELETE(new Request(url(`/${data.id}`), { method: "DELETE", headers }), photoCtx(data.id))).status).toBe(404);
    expect((await upload(PNG)).status).toBe(404);
  });

  it("lists with pagination, serves the image, renames and deletes", async () => {
    for (const l of ["One photo", "Two photo", "Three photo"]) await upload(PNG, l);
    const page = await (await list.GET(new Request(url("?page=2&pageSize=2")), ctx())).json();
    expect(page.meta).toMatchObject({ page: 2, pageSize: 2, total: 3, totalPages: 2, limit: 60 });
    expect(page.data).toHaveLength(1);
    const id = page.data[0].id as string;

    const img = await file.GET(new Request(url(`/${id}/file`)), photoCtx(id));
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(PNG);

    const renamed = await one.PATCH(
      new Request(url(`/${id}`), { method: "PATCH", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ label: "Blue tote" }) }),
      photoCtx(id),
    );
    expect((await renamed.json()).data.label).toBe("Blue tote");

    const key = page.data[0].key as string;
    expect((await one.DELETE(new Request(url(`/${id}`), { method: "DELETE", headers }), photoCtx(id))).status).toBe(200);
    await Promise.all(afterTasks);
    expect(sandboxCalls).toContain(`run npx wrangler r2 object delete xdosdev-template-photos/${key} --local`);
    expect(await prisma.projectPhoto.count({ where: { projectId } })).toBe(2);
    expect(await prisma.auditLog.count({ where: { entityId: id, action: { in: ["photo.update", "photo.delete"] } } })).toBe(2);
  });

  it("exports a CSV without image data and gives the agent labelled addresses", async () => {
    await upload(PNG, "=HYPERLINK(evil)");
    const csv = await (await exportRoute.GET(new Request(url("/export")), ctx())).text();
    expect(csv.split("\r\n")[0]).toBe("Description,Address on site,Type,Size (KB),Uploaded,Uploaded by");
    expect(csv).toContain("'=HYPERLINK(evil)");
    const agent = await photosForAgent(projectId);
    expect(agent[0]).toMatchObject({ label: "=HYPERLINK(evil)", siteUrl: expect.stringMatching(/^\/api\/photos\/.+\.png$/) });
  });

  it("stops at the per-project limit", async () => {
    await prisma.projectPhoto.createMany({
      data: Array.from({ length: 60 }, () => ({ projectId, key: `${randomUUID()}.png`, contentType: "image/png", sizeBytes: 12, label: "Filler", data: PNG })),
    });
    expect((await upload(PNG)).status).toBe(409);
  });

  it("refuses cross-site uploads", async () => {
    const form = new FormData();
    form.set("file", new File([PNG], "a.png"));
    form.set("label", "A photo");
    const res = await list.POST(new Request(url(), { method: "POST", headers: { ...headers, origin: "https://evil.example" }, body: form }), ctx());
    expect(res.status).toBe(403);
  });
});

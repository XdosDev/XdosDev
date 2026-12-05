import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { CloudflareClient, CloudflareError, assetHash } from "@/lib/cloudflare/client";
import { BuildError, collectBuildOutput, contentTypeFor, type BuildSource } from "@/lib/publish/build-output";
import { applyRemoteMigrations } from "@/lib/publish/migrations";
import { WORKER_SETTINGS } from "@/config/publish";

vi.mock("server-only", () => ({}));

const enc = (s: string) => new TextEncoder().encode(s);

/** A sandbox stand-in: a file tree plus canned answers for the build and `find` commands. */
function fakeSource(files: Record<string, string>, opts: { buildExit?: number; workerDirs?: string[] } = {}): BuildSource & { reads: string[] } {
  const reads: string[] = [];
  const under = (prefix: string) => Object.keys(files).filter((p) => p.startsWith(prefix));
  return {
    reads,
    async run(cmd) {
      if (cmd.includes("npm run build")) return { exitCode: opts.buildExit ?? 0, output: "" };
      if (cmd.startsWith("find dist/client")) {
        const assets = under("dist/client/").map((p) => `${p.slice("dist/client/".length)}\t${files[p]!.length}`);
        const dirs = opts.workerDirs ?? ["dist/site"];
        const migs = under("migrations/").map((p) => p.slice("migrations/".length)).sort();
        return { exitCode: 0, output: `${assets.join("\n")}\n--\n${dirs.join("\n")}\n--\n${migs.join("\n")}\n` };
      }
      if (cmd.startsWith("find dist/site")) {
        return { exitCode: 0, output: under("dist/site/").filter((p) => /\.(m?js|wasm)$/.test(p)).map((p) => `${p.slice("dist/site/".length)}\t${files[p]!.length}`).join("\n") };
      }
      return { exitCode: 1, output: "" };
    },
    async readBytes(p) {
      reads.push(p);
      if (!(p in files)) throw new Error(`no file ${p}`);
      return enc(files[p]!);
    },
  };
}

const goodTree = {
  "dist/client/index.html": "<html></html>",
  "dist/client/assets/app.js": "console.log(1)",
  "dist/client/.assetsignore": "wrangler.json\n.dev.vars",
  "dist/site/wrangler.json": JSON.stringify({ main: "index.js", r2_buckets: [{ binding: "PHOTOS", bucket_name: "someone-elses" }] }),
  "dist/site/index.js": "export default {}",
  "dist/site/index.js.map": "{}",
  "migrations/0001_products.sql": "CREATE TABLE products (id TEXT);",
  "migrations/0002_orders.sql": "CREATE TABLE orders (id TEXT);",
};

describe("publish: build output", () => {
  it("collects assets, the worker's modules and migrations, skipping private files and source maps", async () => {
    const out = await collectBuildOutput(fakeSource(goodTree));
    expect(out.assets.map((a) => a.path).sort()).toEqual(["assets/app.js", "index.html"]);
    expect(out.assets.find((a) => a.path === "index.html")!.contentType).toBe("text/html; charset=utf-8");
    expect(out.mainModule).toBe("index.js");
    expect(out.modules).toEqual([{ name: "index.js", bytes: enc("export default {}"), contentType: "application/javascript+module" }]);
    expect(out.migrations.map((m) => m.name)).toEqual(["0001_products.sql", "0002_orders.sql"]);
    // Only `main` is read from the build's own config; its bindings are ignored (none are returned).
    expect(out).not.toHaveProperty("bindings");
  });

  it("refuses to publish a failed build", async () => {
    await expect(collectBuildOutput(fakeSource(goodTree, { buildExit: 2 }))).rejects.toBeInstanceOf(BuildError);
  });

  it("rejects path tricks, odd entry names and odd migration names", async () => {
    await expect(collectBuildOutput(fakeSource({ ...goodTree, "dist/client/../../etc/x": "x" }))).rejects.toThrow(/unusual name/);
    await expect(collectBuildOutput(fakeSource({ ...goodTree, "dist/site/wrangler.json": JSON.stringify({ main: "../../evil.js" }) }))).rejects.toThrow(/entry file/);
    await expect(collectBuildOutput(fakeSource({ ...goodTree, "migrations/drop everything.sql": "x" }))).rejects.toThrow(/unexpected name/);
    await expect(collectBuildOutput(fakeSource(goodTree, { workerDirs: ["dist/a", "dist/b"] }))).rejects.toThrow(/exactly one/);
  });

  it("requires a home page", async () => {
    const { ["dist/client/index.html"]: _drop, ...noIndex } = goodTree;
    void _drop;
    await expect(collectBuildOutput(fakeSource(noIndex))).rejects.toThrow(/home page/);
  });

  it("guesses content types", () => {
    expect(contentTypeFor("a/b.webp")).toBe("image/webp");
    expect(contentTypeFor("x.unknownext")).toBe("application/octet-stream");
  });
});

describe("publish: remote migrations", () => {
  it("applies only new migrations, in order, each recorded in the same batch", async () => {
    const calls: string[] = [];
    const cf = {
      d1Query: vi.fn(async (_db: string, sql: string) => {
        calls.push(sql);
        return sql.startsWith("SELECT name") ? [{ name: "0001_products.sql" }] : [];
      }),
    };
    const done = await applyRemoteMigrations(cf as never, "db-1", [
      { name: "0002_orders.sql", sql: "CREATE TABLE orders (id TEXT);\n" },
      { name: "0001_products.sql", sql: "CREATE TABLE products (id TEXT);" },
    ]);
    expect(done).toEqual(["0002_orders.sql"]);
    expect(calls.at(-1)).toBe("CREATE TABLE orders (id TEXT);\nINSERT INTO d1_migrations (name) VALUES ('0002_orders.sql');");
  });

  it("refuses a migration name that could inject SQL", async () => {
    const cf = { d1Query: vi.fn(async () => []) };
    await expect(applyRemoteMigrations(cf as never, "db", [{ name: "0001_x'); DROP TABLE t;--.sql", sql: "" }])).rejects.toThrow(/Unexpected migration name/);
  });
});

describe("publish: worker settings", () => {
  it("match both templates' wrangler.jsonc", () => {
    for (const t of ["shop", "services"]) {
      const raw = readFileSync(path.resolve(__dirname, `../../templates/${t}/wrangler.jsonc`), "utf8").replace(/^\s*\/\/.*$/gm, "");
      const cfg = JSON.parse(raw) as { compatibility_date: string; compatibility_flags: string[]; assets: Record<string, unknown> };
      expect(cfg.compatibility_date, t).toBe(WORKER_SETTINGS.compatibilityDate);
      expect(cfg.compatibility_flags, t).toEqual(WORKER_SETTINGS.compatibilityFlags);
      expect(cfg.assets, t).toEqual(WORKER_SETTINGS.assets);
    }
  });
});

describe("Cloudflare client", () => {
  type Call = { url: string; method: string; auth: string | null; body: unknown };
  function fakeFetch(answers: (c: Call) => { status?: number; result?: unknown; errors?: { code: number; message: string }[] }) {
    const calls: Call[] = [];
    const impl = (async (url: string, init: RequestInit) => {
      const c: Call = { url, method: init.method ?? "GET", auth: new Headers(init.headers).get("authorization"), body: init.body };
      calls.push(c);
      const a = answers(c);
      const status = a.status ?? 200;
      return new Response(JSON.stringify({ success: status < 400, result: a.result ?? null, errors: a.errors ?? [] }), { status });
    }) as unknown as typeof fetch;
    return { calls, impl };
  }

  it("hashes assets as 32 hex characters, stable for the same content", () => {
    const h = assetHash({ path: "index.html", bytes: enc("hi") });
    expect(h).toMatch(/^[0-9a-f]{32}$/);
    expect(assetHash({ path: "index.html", bytes: enc("hi") })).toBe(h);
    expect(assetHash({ path: "index.css", bytes: enc("hi") })).not.toBe(h);
  });

  it("uploads only the files Cloudflare asks for, with the session token, and returns the completion token", async () => {
    const files = [
      { path: "index.html", bytes: enc("<html>"), contentType: "text/html" },
      { path: "assets/a.js", bytes: enc("1"), contentType: "text/javascript" },
    ];
    const wanted = assetHash(files[1]!);
    const { calls, impl } = fakeFetch((c) =>
      c.url.includes("assets-upload-session") ? { result: { jwt: "session-jwt", buckets: [[wanted]] } } : { status: 201, result: { jwt: "done-jwt" } },
    );
    const cf = new CloudflareClient("acct", "account-token", impl);
    expect(await cf.uploadAssets("xdos-a-1", files)).toBe("done-jwt");
    expect(calls).toHaveLength(2);
    expect(calls[0]!.auth).toBe("Bearer account-token");
    expect(calls[1]!.auth).toBe("Bearer session-jwt");
    const form = calls[1]!.body as FormData;
    expect([...form.keys()]).toEqual([wanted]);
    expect(await (form.get(wanted) as Blob).text()).toBe(Buffer.from("1").toString("base64"));
  });

  it("deploys the worker with the builder's bindings, including the Paystack secret", async () => {
    const { calls, impl } = fakeFetch(() => ({ result: {} }));
    const cf = new CloudflareClient("acct", "t", impl);
    await cf.putWorker({
      scriptName: "xdos-a-1",
      mainModule: "index.js",
      modules: [{ name: "index.js", bytes: enc("export default {}"), contentType: "application/javascript+module" }],
      assetsJwt: "done-jwt",
      assetsConfig: { ...WORKER_SETTINGS.assets },
      bindings: [
        { type: "d1", name: "DB", id: "db-uuid" },
        { type: "r2_bucket", name: "PHOTOS", bucket_name: "xdos-a-1" },
        { type: "secret_text", name: "PAYSTACK_SECRET_KEY", text: "sk_test_x" },
      ],
      compatibilityDate: WORKER_SETTINGS.compatibilityDate,
      compatibilityFlags: WORKER_SETTINGS.compatibilityFlags,
    });
    expect(calls[0]!.method).toBe("PUT");
    expect(calls[0]!.url).toBe("https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/xdos-a-1");
    const form = calls[0]!.body as FormData;
    const meta = JSON.parse(await (form.get("metadata") as Blob).text());
    expect(meta).toMatchObject({ main_module: "index.js", assets: { jwt: "done-jwt" }, compatibility_flags: ["nodejs_compat"] });
    expect(meta.bindings).toContainEqual({ type: "secret_text", name: "PAYSTACK_SECRET_KEY", text: "sk_test_x" });
    expect((form.get("index.js") as Blob).type).toBe("application/javascript+module");
  });

  it("reports Cloudflare errors with codes but without the account id or request body", async () => {
    const { impl } = fakeFetch(() => ({ status: 400, errors: [{ code: 7406, message: "limit reached" }] }));
    const cf = new CloudflareClient("acct-secretish", "t", impl);
    const err = await cf.createD1("xdos-a").catch((e) => e);
    expect(err).toBeInstanceOf(CloudflareError);
    expect(err.has(7406)).toBe(true);
    expect(err.message).not.toContain("acct-secretish");
  });

  it("deletes a worker secret, treating a missing one as fine", async () => {
    const ok = fakeFetch(() => ({ result: {} }));
    await new CloudflareClient("acct", "t", ok.impl).deleteWorkerSecret("xdos-a-1", "PAYSTACK_SECRET_KEY");
    expect(ok.calls[0]).toMatchObject({ method: "DELETE", url: "https://api.cloudflare.com/client/v4/accounts/acct/workers/scripts/xdos-a-1/secrets/PAYSTACK_SECRET_KEY" });
    const missing = new CloudflareClient("a", "t", fakeFetch(() => ({ status: 404, errors: [{ code: 10056, message: "not found" }] })).impl);
    await expect(missing.deleteWorkerSecret("xdos-a-1", "PAYSTACK_SECRET_KEY")).resolves.toBeUndefined();
  });

  it("treats an existing bucket or a missing worker as fine", async () => {
    const exists = new CloudflareClient("a", "t", fakeFetch(() => ({ status: 409, errors: [{ code: 10004, message: "exists" }] })).impl);
    await expect(exists.createR2Bucket("xdos-a")).resolves.toBeUndefined();
    const gone = new CloudflareClient("a", "t", fakeFetch(() => ({ status: 404, errors: [{ code: 10007, message: "not found" }] })).impl);
    await expect(gone.deleteWorker("xdos-a")).resolves.toBeUndefined();
  });
});

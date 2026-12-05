import "server-only";
import { createHash } from "node:crypto";

/**
 * Minimal Cloudflare REST client for publishing (no SDK dependency).
 * The account token is sent only to api.cloudflare.com and never logged; error messages
 * carry Cloudflare's error codes and messages, never request bodies.
 */
const API = "https://api.cloudflare.com/client/v4";
const TIMEOUT_MS = 60_000;

export class CloudflareError extends Error {
  constructor(
    message: string,
    public status: number,
    public codes: number[],
  ) {
    super(message);
  }
  has(code: number) {
    return this.codes.includes(code);
  }
}

type Envelope<T> = { success: boolean; result: T; errors?: { code: number; message: string }[] | null };

export type AssetFile = { path: string; bytes: Uint8Array; contentType: string };
export type WorkerModule = { name: string; bytes: Uint8Array; contentType: string };
export type WorkerBinding =
  | { type: "d1"; name: string; id: string }
  | { type: "r2_bucket"; name: string; bucket_name: string }
  | { type: "secret_text"; name: string; text: string };

/** Content key for an asset: SHA-256 of the bytes and extension, as 32 hex characters (Cloudflare's format). */
export function assetHash(file: { path: string; bytes: Uint8Array }): string {
  const ext = file.path.includes(".") ? file.path.slice(file.path.lastIndexOf(".") + 1) : "";
  return createHash("sha256").update(Buffer.from(file.bytes).toString("base64") + ext).digest("hex").slice(0, 32);
}

const blob = (bytes: Uint8Array, type: string) => new Blob([new Uint8Array(bytes)], { type });

export class CloudflareClient {
  constructor(
    private accountId: string,
    private token: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private async call<T>(method: string, path: string, init: { json?: unknown; body?: BodyInit; headers?: Record<string, string>; bearer?: string } = {}): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${API}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${init.bearer ?? this.token}`,
          ...(init.json !== undefined ? { "content-type": "application/json" } : {}),
          ...init.headers,
        },
        body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      throw new CloudflareError(`Couldn't reach Cloudflare (${e instanceof Error ? e.name : "network error"}).`, 0, []);
    }
    let body: Envelope<T> | null = null;
    try {
      body = (await res.json()) as Envelope<T>;
    } catch {
      body = null;
    }
    if (!res.ok || !body?.success) {
      const errors = body?.errors ?? [];
      const detail = errors.map((e) => `${e.code}: ${e.message}`).join("; ") || `HTTP ${res.status}`;
      throw new CloudflareError(`Cloudflare ${method} ${path.split("?")[0]!.replace(this.accountId, ":account")} failed — ${detail}`, res.status, errors.map((e) => e.code));
    }
    return body.result;
  }

  private acct(path: string) {
    return `/accounts/${encodeURIComponent(this.accountId)}${path}`;
  }

  // ---------- D1 ----------
  async createD1(name: string): Promise<string> {
    const r = await this.call<{ uuid: string }>("POST", this.acct("/d1/database"), { json: { name } });
    return r.uuid;
  }

  async findD1(name: string): Promise<string | null> {
    const r = await this.call<{ uuid: string; name: string }[]>("GET", this.acct(`/d1/database?name=${encodeURIComponent(name)}`));
    return r.find((d) => d.name === name)?.uuid ?? null;
  }

  /** Runs one or more statements (joined by semicolons) as a batch. */
  async d1Query<Row = Record<string, unknown>>(databaseId: string, sql: string, params?: unknown[]): Promise<Row[]> {
    const r = await this.call<{ results: Row[] }[]>("POST", this.acct(`/d1/database/${encodeURIComponent(databaseId)}/query`), {
      json: params ? { sql, params } : { sql },
    });
    return r.at(-1)?.results ?? [];
  }

  // ---------- R2 ----------
  async createR2Bucket(name: string): Promise<void> {
    try {
      await this.call("POST", this.acct("/r2/buckets"), { json: { name } });
    } catch (e) {
      // 10004: the bucket already exists in this account (an earlier publish created it).
      if (e instanceof CloudflareError && (e.has(10004) || e.status === 409)) return;
      throw e;
    }
  }

  async putR2Object(bucket: string, key: string, bytes: Uint8Array, contentType: string): Promise<void> {
    await this.call("PUT", this.acct(`/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodeURIComponent(key)}`), {
      body: new Uint8Array(bytes),
      headers: { "content-type": contentType },
    });
  }

  async deleteR2Object(bucket: string, key: string): Promise<void> {
    try {
      await this.call("DELETE", this.acct(`/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodeURIComponent(key)}`));
    } catch (e) {
      if (e instanceof CloudflareError && e.status === 404) return;
      throw e;
    }
  }

  // ---------- Workers ----------
  /** Uploads static assets (only those Cloudflare doesn't already have) and returns the completion token. */
  async uploadAssets(scriptName: string, files: AssetFile[]): Promise<string> {
    const byHash = new Map<string, AssetFile>();
    const manifest: Record<string, { hash: string; size: number }> = {};
    for (const f of files) {
      const hash = assetHash(f);
      byHash.set(hash, f);
      manifest[f.path.startsWith("/") ? f.path : `/${f.path}`] = { hash, size: f.bytes.byteLength };
    }
    const session = await this.call<{ jwt: string; buckets?: string[][] }>("POST", this.acct(`/workers/scripts/${encodeURIComponent(scriptName)}/assets-upload-session`), {
      json: { manifest },
    });
    let completion = session.jwt;
    for (const bucket of session.buckets ?? []) {
      const form = new FormData();
      for (const hash of bucket) {
        const f = byHash.get(hash);
        if (!f) throw new CloudflareError("Cloudflare asked for a file that isn't in the upload.", 0, []);
        form.append(hash, blob(new TextEncoder().encode(Buffer.from(f.bytes).toString("base64")), f.contentType), hash);
      }
      const r = await this.call<{ jwt?: string } | null>("POST", this.acct("/workers/assets/upload?base64=true"), { body: form, bearer: session.jwt });
      if (r?.jwt) completion = r.jwt;
    }
    return completion;
  }

  /** Uploads and deploys a Worker version with its assets and bindings. */
  async putWorker(input: {
    scriptName: string;
    mainModule: string;
    modules: WorkerModule[];
    assetsJwt: string;
    assetsConfig: Record<string, unknown>;
    bindings: WorkerBinding[];
    compatibilityDate: string;
    compatibilityFlags: readonly string[];
  }): Promise<void> {
    const metadata = {
      main_module: input.mainModule,
      compatibility_date: input.compatibilityDate,
      compatibility_flags: input.compatibilityFlags,
      assets: { jwt: input.assetsJwt, config: input.assetsConfig },
      bindings: input.bindings,
      observability: { enabled: true },
    };
    const form = new FormData();
    form.append("metadata", blob(new TextEncoder().encode(JSON.stringify(metadata)), "application/json"));
    for (const m of input.modules) form.append(m.name, blob(m.bytes, m.contentType), m.name);
    await this.call("PUT", this.acct(`/workers/scripts/${encodeURIComponent(input.scriptName)}`), { body: form });
  }

  async workersSubdomain(): Promise<string> {
    const r = await this.call<{ subdomain: string }>("GET", this.acct("/workers/subdomain"));
    return r.subdomain;
  }

  async enableWorkersDev(scriptName: string): Promise<void> {
    await this.call("POST", this.acct(`/workers/scripts/${encodeURIComponent(scriptName)}/subdomain`), { json: { enabled: true, previews_enabled: false } });
  }

  /** Removes a Worker secret. Cloudflare keeps secrets across uploads, so leaving one out of the bindings isn't enough. */
  async deleteWorkerSecret(scriptName: string, secretName: string): Promise<void> {
    try {
      await this.call("DELETE", this.acct(`/workers/scripts/${encodeURIComponent(scriptName)}/secrets/${encodeURIComponent(secretName)}`));
    } catch (e) {
      // Not set (10056 / 404): nothing to remove.
      if (e instanceof CloudflareError && (e.status === 404 || e.has(10056))) return;
      throw e;
    }
  }

  async deleteWorker(scriptName: string): Promise<void> {
    try {
      await this.call("DELETE", this.acct(`/workers/scripts/${encodeURIComponent(scriptName)}?force=true`));
    } catch (e) {
      // 10007: no such Worker (already taken down).
      if (e instanceof CloudflareError && (e.status === 404 || e.has(10007))) return;
      throw e;
    }
  }
}

import "server-only";
import { SANDBOX } from "@/config/ai";
import { PUBLISH_LIMITS } from "@/config/publish";
import type { AssetFile, WorkerModule } from "@/lib/cloudflare/client";

/** What publishing needs from the sandbox: run a command in the app folder and read a file. */
export interface BuildSource {
  run(cmd: string, timeoutMs: number): Promise<{ exitCode: number; output: string }>;
  readBytes(path: string): Promise<Uint8Array>;
}

export type BuildOutput = {
  assets: AssetFile[];
  mainModule: string;
  modules: WorkerModule[];
  migrations: { name: string; sql: string }[];
};

export class BuildError extends Error {}

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
  txt: "text/plain; charset=utf-8",
  xml: "application/xml",
  webmanifest: "application/manifest+json",
  woff: "font/woff",
  woff2: "font/woff2",
};

export function contentTypeFor(path: string): string {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return TYPES[ext] ?? "application/octet-stream";
}

/** Relative paths only: no "..", no absolute paths, no odd characters that could break a shell command. */
const SAFE_REL = /^(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9_@.\-][A-Za-z0-9_@.\-/]*$/;
const MODULE_NAME = /^[A-Za-z0-9_.-]+\.(?:m?js|wasm)$/;
const MIGRATION_NAME = /^\d{4}_[a-z0-9_]+\.sql$/;

/** Files never to publish even if the build left them in the output (see the plugin's .assetsignore). */
const NEVER = new Set([".assetsignore", "wrangler.json", ".dev.vars", ".env"]);

function listFiles(listing: string): { path: string; size: number }[] {
  return listing
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [path = "", size = "0"] = l.split("\t");
      return { path, size: Number(size) };
    });
}

/**
 * Builds the site in the sandbox (the same build the agent runs) and reads back the static
 * assets, the Worker's modules and the migrations. Code in the sandbox is untrusted: paths
 * are checked, sizes capped, and the Worker's settings and bindings come from the builder.
 */
export async function collectBuildOutput(src: BuildSource): Promise<BuildOutput> {
  const build = await src.run(SANDBOX.buildCommand, SANDBOX.buildTimeoutMs);
  if (build.exitCode !== 0) {
    throw new BuildError("Your site didn't build, so it wasn't published. Ask the AI to run a build and fix the errors, then publish again.");
  }

  // Assets: dist/client. Worker: the one dist/<name>/ folder holding the plugin's wrangler.json.
  const listed = await src.run(
    "find dist/client -type f -printf '%P\\t%s\\n' && echo '--' && find dist -mindepth 2 -maxdepth 2 -name wrangler.json -printf '%h\\n' && echo '--' && find migrations -maxdepth 1 -type f -name '*.sql' -printf '%f\\n' | sort",
    60_000,
  );
  if (listed.exitCode !== 0) throw new BuildError("The build finished but its output couldn't be read. Please publish again.");
  const [assetPart = "", workerPart = "", migrationPart = ""] = listed.output.split("\n--\n");

  const assetEntries = listFiles(assetPart).filter((f) => !NEVER.has(f.path.split("/").pop()!));
  if (!assetEntries.some((f) => f.path === "index.html")) throw new BuildError("The build didn't produce a home page (index.html).");
  if (assetEntries.length > PUBLISH_LIMITS.maxAssetFiles) throw new BuildError(`Your site has too many files (${assetEntries.length}; the limit is ${PUBLISH_LIMITS.maxAssetFiles}).`);
  let total = 0;
  for (const f of assetEntries) {
    if (!SAFE_REL.test(f.path)) throw new BuildError(`The build produced a file with an unusual name (${f.path.slice(0, 80)}). Rename it and publish again.`);
    if (f.size > PUBLISH_LIMITS.maxAssetFileBytes) throw new BuildError(`${f.path} is too large to publish (limit 25 MB per file).`);
    total += f.size;
  }
  if (total > PUBLISH_LIMITS.maxTotalAssetBytes) throw new BuildError("Your site's files add up to more than 100 MB. Use smaller images and publish again.");

  const workerDirs = workerPart.split("\n").map((l) => l.trim()).filter(Boolean);
  if (workerDirs.length !== 1 || !SAFE_REL.test(workerDirs[0]!)) throw new BuildError("The build output didn't contain exactly one server bundle.");
  const workerDir = workerDirs[0]!;
  const config = JSON.parse(new TextDecoder().decode(await src.readBytes(`${workerDir}/wrangler.json`))) as { main?: unknown };
  const mainModule = typeof config.main === "string" ? config.main : "";
  if (!MODULE_NAME.test(mainModule)) throw new BuildError("The server bundle's entry file is missing or has an unexpected name.");

  const moduleList = await src.run(`find ${workerDir} -maxdepth 1 -type f \\( -name '*.js' -o -name '*.mjs' -o -name '*.wasm' \\) -printf '%f\\t%s\\n'`, 60_000);
  const moduleEntries = listFiles(moduleList.output).filter((m) => MODULE_NAME.test(m.path));
  if (!moduleEntries.some((m) => m.path === mainModule)) throw new BuildError("The server bundle's entry file wasn't found.");
  if (moduleEntries.reduce((n, m) => n + m.size, 0) > PUBLISH_LIMITS.maxWorkerBytes) throw new BuildError("Your site's server code is too large to publish.");

  const migrationNames = migrationPart.split("\n").map((l) => l.trim()).filter(Boolean);
  const bad = migrationNames.find((n) => !MIGRATION_NAME.test(n));
  if (bad) throw new BuildError(`The database change file "${bad.slice(0, 80)}" has an unexpected name (use e.g. 0004_add_reviews.sql).`);

  const assets: AssetFile[] = [];
  for (const f of assetEntries) assets.push({ path: f.path, bytes: await src.readBytes(`dist/client/${f.path}`), contentType: contentTypeFor(f.path) });
  const modules: WorkerModule[] = [];
  for (const m of moduleEntries) {
    modules.push({
      name: m.path,
      bytes: await src.readBytes(`${workerDir}/${m.path}`),
      contentType: m.path.endsWith(".wasm") ? "application/wasm" : "application/javascript+module",
    });
  }
  const migrations = [];
  for (const name of migrationNames) migrations.push({ name, sql: new TextDecoder().decode(await src.readBytes(`migrations/${name}`)) });
  return { assets, mainModule, modules, migrations };
}

/** BuildSource for an E2B sandbox (paths relative to the app folder). */
export function sandboxBuildSource(sandbox: {
  commands: { run(cmd: string, opts: { cwd: string; timeoutMs: number }): Promise<{ exitCode: number; stdout: string; stderr: string }> };
  files: { read(path: string, opts: { format: "bytes" }): Promise<Uint8Array> };
}): BuildSource {
  return {
    async run(cmd, timeoutMs) {
      try {
        const r = await sandbox.commands.run(cmd, { cwd: SANDBOX.appDir, timeoutMs });
        return { exitCode: r.exitCode, output: r.stdout };
      } catch (e) {
        // E2B throws CommandExitError for a non-zero exit; it carries the exit code.
        const exitCode = typeof (e as { exitCode?: unknown }).exitCode === "number" ? (e as { exitCode: number }).exitCode : 1;
        return { exitCode: exitCode || 1, output: String((e as { stdout?: unknown }).stdout ?? "") };
      }
    },
    readBytes: (path) => sandbox.files.read(`${SANDBOX.appDir}/${path}`, { format: "bytes" }),
  };
}

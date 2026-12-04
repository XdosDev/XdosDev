/** Publishing generated sites to Cloudflare Workers. */
export const PUBLISH_LIMITS = {
  /** Publishes per project in any 24 hours. */
  maxPerProjectPerDay: 20,
  /** A QUEUED/RUNNING publish older than this is from a crashed process and is marked failed. */
  staleAfterMs: 15 * 60_000,
  /** Static asset limits (Cloudflare's free plan allows 20,000 files of up to 25 MiB). */
  maxAssetFiles: 2_000,
  maxAssetFileBytes: 25 * 1024 * 1024,
  maxTotalAssetBytes: 100 * 1024 * 1024,
  /** Worker code before compression; Cloudflare's free plan allows 3 MB compressed. */
  maxWorkerBytes: 10 * 1024 * 1024,
  /** How long to wait for a new site to answer /api/health before calling it done anyway. */
  healthWaitMs: 60_000,
} as const;

/**
 * How each template's Worker runs on Cloudflare. Mirrors templates/<name>/wrangler.jsonc
 * (a test keeps them in step). Taken from here, never from the sandbox's build output,
 * so code built in the sandbox can't choose its own bindings or settings.
 */
export const WORKER_SETTINGS = {
  compatibilityDate: "2026-11-01",
  compatibilityFlags: ["nodejs_compat"],
  assets: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] },
} as const;

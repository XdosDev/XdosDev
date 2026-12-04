/**
 * AI agent limits, model prices and credit sizes.
 * Pricing for Xdosdev plans is not final: change numbers here, not in code.
 */

/** USD per million tokens. Source: Anthropic pricing for each model. */
export type ModelPrice = { input: number; output: number; cacheWrite5m: number; cacheRead: number };

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite5m: 2.5, cacheRead: 0.1 },
  // Server-side fallback target for Sonnet 5.5 refusals in the cyber / frontier_llm categories.
  "claude-sonnet-5": { input: 2, output: 10, cacheWrite5m: 2.5, cacheRead: 0.2 },
};

export const AGENT_LIMITS = {
  /** Model calls allowed for one owner prompt before the run stops. */
  maxStepsPerPrompt: 25,
  /** Output token ceiling per model call (thinking counts toward it). */
  maxTokensPerCall: 32_000,
  /** Effort level for the agent; "medium" is the recommended start for multi-step tool use on Sonnet 5.5. */
  effort: "medium" as const,
  /** Hard ceiling on what one prompt may spend, in micro-USD ($1.50). */
  maxCostPerPromptMicros: 1_500_000,
  /** Hard ceiling on what one account may spend per Lagos calendar day, in micro-USD ($5.00). */
  dailySpendCapMicros: 5_000_000,
  /** Max owner prompt length, in characters. */
  maxPromptChars: 4_000,
  /** A RUNNING run not updated for this long is treated as crashed. */
  staleRunMs: 15 * 60 * 1000,
  /** Largest file the agent may write. */
  maxFileBytes: 200_000,
  /** Characters of build output / logs returned to the model. */
  maxToolOutputChars: 8_000,
  /** Times a turn is re-issued if the streamed tool input can't be parsed. */
  maxJsonRetries: 2,
} as const;

export const CREDITS = {
  /** Free credits given once to every account at first sign-in. */
  signupGrant: 30,
  /** Credits one owner prompt costs. Refunded if the agent never got to work. */
  perPrompt: 1,
} as const;

export const SANDBOX = {
  /** Where the template lives inside the E2B sandbox. */
  appDir: "/home/user/app",
  /** Vite dev server port that serves the live preview. */
  previewPort: 5173,
  /** Sandbox lifetime; extended on every agent run and preview start. */
  timeoutMs: 30 * 60 * 1000,
  /** File written by the dev server, read by the agent's get_preview_log tool. */
  devLogPath: "/tmp/xdos-dev.log",
  buildTimeoutMs: 180_000,
  /** The agent's run_build: migrate the preview's local D1, then type-check and build. */
  buildCommand: "npm run db:migrate:local && npm run build",
  migrateCommand: "npm run db:migrate:local",
  startTimeoutMs: 120_000,
} as const;

/** Lagos is UTC+1 all year (no daylight saving). */
export const LAGOS_UTC_OFFSET_MINUTES = 60;

import "server-only";
import { z } from "zod";

/**
 * Server environment. Every secret comes from the environment — never from the repo.
 * Optional integrations are allowed to be missing so the builder still starts;
 * the admin Integrations page reports which ones are configured.
 */
const optional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? undefined : v))
  .optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Where this server runs. Defaults to the safest value. Only "local" may print sign-in codes to the log. */
  APP_ENV: z.enum(["local", "staging", "production"]).default("production"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  SMS_PROVIDER: z.enum(["console"]).default("console"),
  ADMIN_PHONES: optional,
  APP_SITES_DOMAIN: z.string().min(3).default("xdosdev.com"),

  ANTHROPIC_API_KEY: optional,
  /**
   * Same key under another name. Claude Code cloud sessions don't pass ANTHROPIC_API_KEY on to
   * the commands they run, so a builder started from one reads this name instead.
   */
  XDOS_ANTHROPIC_API_KEY: optional,
  /** The same name as it was saved in some cloud environments (variable names are case-sensitive). */
  Xdos_ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: z.string().min(1).default("claude-sonnet-5-5"),
  E2B_API_KEY: optional,
  /** E2B template built from templates/shop by `npm run e2b:build-template`. */
  E2B_TEMPLATE_SHOP: z.string().min(1).default("xdosdev-shop"),
  /** E2B template built from templates/services by `npm run e2b:build-template -- services`. */
  E2B_TEMPLATE_SERVICES: z.string().min(1).default("xdosdev-services"),
  CLOUDFLARE_ACCOUNT_ID: optional,
  CLOUDFLARE_API_TOKEN: optional,
  PAYSTACK_SECRET_KEY: optional,
  PAYSTACK_PUBLIC_KEY: optional,
  /**
   * 32-byte key (64 hex characters, `openssl rand -hex 32`) that encrypts customers' Paystack
   * secret keys at rest. Without it, owners can't save payment keys.
   */
  SECRETS_ENCRYPTION_KEY: z
    .string()
    .trim()
    .transform((v) => (v === "" ? undefined : v))
    .pipe(z.string().regex(/^[0-9a-fA-F]{64}$/, "SECRETS_ENCRYPTION_KEY must be 64 hex characters").optional())
    .optional(),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment — ${issues}`);
  }
  if (parsed.data.SMS_PROVIDER === "console" && parsed.data.APP_ENV !== "local") {
    throw new Error(
      "SMS_PROVIDER=console prints sign-in codes to the server log and is only allowed when APP_ENV=local.",
    );
  }
  cached = {
    ...parsed.data,
    ANTHROPIC_API_KEY:
      parsed.data.ANTHROPIC_API_KEY ?? parsed.data.XDOS_ANTHROPIC_API_KEY ?? parsed.data.Xdos_ANTHROPIC_API_KEY,
  };
  return cached;
}

/** Phones (E.164) that are given the ADMIN role when they sign in. */
export function adminPhones(): Set<string> {
  const raw = env().ADMIN_PHONES ?? "";
  return new Set(
    raw
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean),
  );
}

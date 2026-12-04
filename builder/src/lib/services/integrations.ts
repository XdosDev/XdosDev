import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { Sandbox, Template } from "e2b";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";

export type IntegrationStatus = "ok" | "not_configured" | "error";

export type IntegrationResult = {
  key: "database" | "claude" | "e2b" | "cloudflare" | "paystack";
  label: string;
  purpose: string;
  envVars: string[];
  status: IntegrationStatus;
  message: string;
  checkedAt: string;
  latencyMs: number | null;
};

const TIMEOUT_MS = 8_000;

type Def = Omit<IntegrationResult, "status" | "message" | "checkedAt" | "latencyMs"> & {
  configured: () => boolean;
  check: (signal: AbortSignal) => Promise<string>;
};

/** Each check is read-only and free: it verifies the key without creating or spending anything. */
const DEFINITIONS: Def[] = [
  {
    key: "database",
    label: "PostgreSQL",
    purpose: "Builder accounts, projects, credits, audit log",
    envVars: ["DATABASE_URL"],
    configured: () => Boolean(env().DATABASE_URL),
    check: async () => {
      await prisma.$queryRaw`SELECT 1`;
      return "Connected.";
    },
  },
  {
    key: "claude",
    label: "Claude API",
    purpose: "The AI agent that edits each site",
    envVars: ["ANTHROPIC_API_KEY (or XDOS_ANTHROPIC_API_KEY)", "ANTHROPIC_MODEL"],
    configured: () => Boolean(env().ANTHROPIC_API_KEY),
    check: async (signal) => {
      const client = new Anthropic({ apiKey: env().ANTHROPIC_API_KEY, maxRetries: 0 });
      const model = await client.models.retrieve(env().ANTHROPIC_MODEL, {}, { signal });
      return `Key works. Model ${model.id} is available.`;
    },
  },
  {
    key: "e2b",
    label: "E2B sandboxes",
    purpose: "One sandbox per project: build and live preview",
    envVars: ["E2B_API_KEY", "E2B_TEMPLATE_SHOP", "E2B_TEMPLATE_SERVICES"],
    configured: () => Boolean(env().E2B_API_KEY),
    check: async () => {
      const opts = { apiKey: env().E2B_API_KEY, requestTimeoutMs: TIMEOUT_MS };
      const page = await Sandbox.list(opts).nextItems();
      const names = { shop: env().E2B_TEMPLATE_SHOP, services: env().E2B_TEMPLATE_SERVICES };
      const missing: string[] = [];
      for (const [kind, name] of Object.entries(names)) {
        if (!(await Template.exists(name, opts))) missing.push(`${kind} ("${name}")`);
      }
      if (missing.length) {
        throw new Error(`Key works, but these templates aren't built yet: ${missing.join(", ")}. Run npm run e2b:build-template.`);
      }
      return `Key works. Shop "${names.shop}" and services "${names.services}" templates are ready. ${page.length} sandbox(es) running.`;
    },
  },
  {
    key: "cloudflare",
    label: "Cloudflare",
    purpose: "Hosting published sites (Workers, D1, R2)",
    envVars: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
    configured: () => Boolean(env().CLOUDFLARE_ACCOUNT_ID && env().CLOUDFLARE_API_TOKEN),
    check: async (signal) => {
      const headers = { authorization: `Bearer ${env().CLOUDFLARE_API_TOKEN}` };
      const account = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env().CLOUDFLARE_ACCOUNT_ID!)}`;
      // Account-owned tokens verify under the account; user tokens under /user.
      let verify = await fetch(`${account}/tokens/verify`, { headers, signal });
      if (!verify.ok) verify = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", { headers, signal });
      const vb = (await verify.json()) as { success: boolean; result?: { status?: string } };
      if (!verify.ok || !vb.success) throw new Error(`Token rejected (HTTP ${verify.status}).`);
      const acct = await fetch(account, { headers, signal });
      if (!acct.ok) throw new Error(`Token is ${vb.result?.status ?? "valid"} but can't read the account (HTTP ${acct.status}).`);
      return `Token is ${vb.result?.status ?? "active"} and can read the account.`;
    },
  },
  {
    key: "paystack",
    label: "Paystack (Xdosdev billing)",
    purpose: "Naira plan subscriptions to Xdosdev Digital LTD — test mode only for the demo",
    envVars: ["PAYSTACK_SECRET_KEY", "PAYSTACK_PUBLIC_KEY"],
    configured: () => Boolean(env().PAYSTACK_SECRET_KEY && env().PAYSTACK_PUBLIC_KEY),
    check: async (signal) => {
      const sk = env().PAYSTACK_SECRET_KEY!;
      const pk = env().PAYSTACK_PUBLIC_KEY!;
      if (!sk.startsWith("sk_test_") || !pk.startsWith("pk_test_")) {
        throw new Error("The demo only accepts Paystack TEST keys (sk_test_… / pk_test_…). Live keys are refused.");
      }
      const res = await fetch("https://api.paystack.co/transaction?perPage=1", {
        headers: { authorization: `Bearer ${sk}` },
        signal,
      });
      if (!res.ok) throw new Error(`Key rejected (HTTP ${res.status}).`);
      return "Test-mode key works.";
    },
  },
];

function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "Key rejected by the Claude API.";
  if (err instanceof Anthropic.NotFoundError) return `Model ${env().ANTHROPIC_MODEL} is not available to this key.`;
  if (err instanceof Anthropic.APIError) return `Claude API error (HTTP ${err.status ?? "?"}).`;
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "TimeoutError") return "Timed out — the service did not answer in 8 seconds.";
    // Never echo keys; messages here are our own or from SDKs that don't include them.
    return err.message.slice(0, 300);
  }
  return "Unknown error.";
}

export async function checkIntegrations(): Promise<IntegrationResult[]> {
  return Promise.all(
    DEFINITIONS.map(async ({ configured, check, ...meta }): Promise<IntegrationResult> => {
      const checkedAt = new Date().toISOString();
      if (!configured()) {
        return { ...meta, status: "not_configured", message: `Set ${meta.envVars.join(", ")} in the server environment.`, checkedAt, latencyMs: null };
      }
      const started = Date.now();
      try {
        const message = await check(AbortSignal.timeout(TIMEOUT_MS));
        return { ...meta, status: "ok", message, checkedAt, latencyMs: Date.now() - started };
      } catch (err) {
        return { ...meta, status: "error", message: describeError(err), checkedAt, latencyMs: Date.now() - started };
      }
    }),
  );
}

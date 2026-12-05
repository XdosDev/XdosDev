import "server-only";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api";
import { CloudflareClient } from "./client";

export function cloudflareConfigured(): boolean {
  return Boolean(env().CLOUDFLARE_ACCOUNT_ID && env().CLOUDFLARE_API_TOKEN);
}

/** Client for Xdosdev's hosting account (published sites). Server-side only. */
export function accountClient(): CloudflareClient {
  const e = env();
  if (!e.CLOUDFLARE_ACCOUNT_ID || !e.CLOUDFLARE_API_TOKEN) throw new ApiError("SERVICE_UNAVAILABLE", "Publishing isn't set up on Xdosdev yet. Please contact support.");
  return new CloudflareClient(e.CLOUDFLARE_ACCOUNT_ID, e.CLOUDFLARE_API_TOKEN);
}

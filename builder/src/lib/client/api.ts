"use client";

export type ApiErrorBody = { code: string; message: string; details?: unknown };
export type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }

  /** Field errors from a Zod flatten() payload, if any. */
  get fieldErrors(): Record<string, string | undefined> {
    const d = this.details as { fieldErrors?: Record<string, string[]>; field?: string } | undefined;
    const out: Record<string, string | undefined> = {};
    if (d?.fieldErrors) for (const [k, v] of Object.entries(d.fieldErrors)) out[k] = v?.[0];
    if (d?.field) out[d.field] = this.message;
    return out;
  }
}

/** Fetches a builder API route and unwraps the standard { success, data, meta } envelope. */
export async function apiFetch<T, M = undefined>(
  path: string,
  init?: RequestInit & { json?: unknown },
): Promise<{ data: T; meta: M }> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError("NETWORK_ERROR", "Can't reach Xdosdev. Check your internet connection and try again.", 0);
  }

  let body: { success: boolean; data?: T; meta?: M; error?: ApiErrorBody } | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok || !body?.success) {
    const err = body?.error ?? { code: "INTERNAL_ERROR", message: `Unexpected response (HTTP ${res.status}).` };
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/auth/otp")) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      // Outside React (no router here): a full navigation also drops any stale client state.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/sign-in?next=${next}`);
    }
    throw new ApiClientError(err.code, err.message, res.status, err.details);
  }
  return { data: body.data as T, meta: body.meta as M };
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  return "Something went wrong. Please try again.";
}

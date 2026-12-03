import type { ApiFailure, ApiSuccess } from "@shared/api-types";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 0,
    public details?: unknown,
  ) {
    super(message);
  }
}

async function request<T, M>(path: string, init: RequestInit): Promise<{ data: T; meta?: M }> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("NETWORK_ERROR", "Can't connect. Check your internet and try again.");
  }
  const body = (await res.json().catch(() => null)) as ApiSuccess<T, M> | ApiFailure | null;
  if (!res.ok || !body || !body.success) {
    const e = body && !body.success ? body.error : { code: "INTERNAL_ERROR", message: "Something went wrong." };
    throw new ApiError(e.code, e.message, res.status, e.details);
  }
  return { data: body.data, meta: body.meta };
}

export function apiGet<T, M = undefined>(path: string, signal?: AbortSignal) {
  return request<T, M>(path, { signal });
}

export function apiPost<T, M = undefined>(path: string, json: unknown, signal?: AbortSignal) {
  return request<T, M>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(json), signal });
}

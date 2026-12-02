import type { ApiFailure, ApiSuccess } from "@shared/api-types";

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export async function apiGet<T, M = undefined>(path: string, signal?: AbortSignal): Promise<{ data: T; meta?: M }> {
  let res: Response;
  try {
    res = await fetch(path, { signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("NETWORK_ERROR", "Can't connect. Check your internet and try again.");
  }
  const body = (await res.json().catch(() => null)) as ApiSuccess<T, M> | ApiFailure | null;
  if (!res.ok || !body || !body.success) {
    const e = body && !body.success ? body.error : { code: "INTERNAL_ERROR", message: "Something went wrong." };
    throw new ApiError(e.code, e.message);
  }
  return { data: body.data, meta: body.meta };
}

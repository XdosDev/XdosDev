import "server-only";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "BAD_ORIGIN"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  BAD_ORIGIN: 403,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

/** Thrown inside handlers to return a standard error response. */
export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function ok<T>(data: T, init?: { status?: number; meta?: Record<string, unknown> }) {
  return NextResponse.json(
    { success: true, data, ...(init?.meta ? { meta: init.meta } : {}) },
    { status: init?.status ?? 200 },
  );
}

export function fail(code: ErrorCode, message: string, details?: unknown) {
  return NextResponse.json(
    { success: false, error: { code, message, ...(details !== undefined ? { details } : {}) } },
    { status: STATUS[code] },
  );
}

/** Wraps a route handler: converts thrown errors to the standard error shape. */
export function handler<Args extends unknown[]>(
  fn: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    try {
      return await fn(...args);
    } catch (err) {
      // Let Next.js internal control-flow errors (prerender bail-out, redirect, notFound) through.
      unstable_rethrow(err);
      if (err instanceof ApiError) return fail(err.code, err.message, err.details);
      if (err instanceof z.ZodError) {
        return fail("VALIDATION_ERROR", "Some fields are not valid.", z.flattenError(err));
      }
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        return fail("CONFLICT", "That value is already taken.");
      }
      console.error("[api] unhandled error", err);
      return fail("INTERNAL_ERROR", "Something went wrong on our side. Please try again.");
    }
  };
}

/** Parses a JSON body with a Zod schema; throws VALIDATION_ERROR on bad JSON. */
export async function parseJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError("VALIDATION_ERROR", "Request body must be valid JSON.");
  }
  return schema.parse(body);
}

/**
 * CSRF defence for cookie-authenticated mutations: the Origin header must match the Host.
 * Combined with SameSite=Lax session cookies.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new ApiError("BAD_ORIGIN", "Missing Origin header.");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError("BAD_ORIGIN", "Invalid Origin header.");
  }
  if (originHost !== host) throw new ApiError("BAD_ORIGIN", "Cross-site request refused.");
}

export function clientIp(req: Request): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim() || null;
  return req.headers.get("x-real-ip");
}

export function userAgent(req: Request): string | null {
  return req.headers.get("user-agent")?.slice(0, 300) ?? null;
}

export const uuidParam = z.uuid({ message: "Invalid id." });

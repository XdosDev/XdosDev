import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError, assertSameOrigin, handler } from "@/lib/api";

describe("handler error format", () => {
  it("maps ApiError to the standard envelope", async () => {
    const res = await handler(async () => {
      throw new ApiError("NOT_FOUND", "Project not found.");
    })();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ success: false, error: { code: "NOT_FOUND", message: "Project not found." } });
  });
  it("maps Zod errors to VALIDATION_ERROR with field details", async () => {
    const res = await handler(async () => {
      z.object({ name: z.string().min(2, "too short") }).parse({ name: "a" });
      return new Response();
    })();
    const body = await res.json();
    expect(res.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details.fieldErrors.name).toEqual(["too short"]);
  });
  it("hides unexpected errors", async () => {
    const res = await handler(async () => {
      throw new Error("db password is hunter2");
    })();
    const body = await res.json();
    expect(res.status).toBe(500);
    expect(JSON.stringify(body)).not.toContain("hunter2");
  });
});

describe("assertSameOrigin", () => {
  const req = (origin: string | null, host = "localhost:3000") =>
    new Request("http://localhost:3000/api/x", { method: "POST", headers: { host, ...(origin ? { origin } : {}) } });
  it("allows same origin", () => expect(() => assertSameOrigin(req("http://localhost:3000"))).not.toThrow());
  it("blocks other origins", () => expect(() => assertSameOrigin(req("https://evil.example"))).toThrow(ApiError));
  it("blocks missing origin", () => expect(() => assertSameOrigin(req(null))).toThrow(ApiError));
});

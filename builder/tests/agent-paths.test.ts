import { describe, expect, it } from "vitest";
import { assertWritable, isHiddenPath, normaliseAgentPath, PathError } from "@/lib/agent/paths";

describe("normaliseAgentPath", () => {
  it("accepts and cleans project-relative paths", () => {
    expect(normaliseAgentPath("src/App.tsx")).toBe("src/App.tsx");
    expect(normaliseAgentPath("./src//components/../App.tsx")).toBe("src/App.tsx");
    expect(normaliseAgentPath("src/")).toBe("src");
    expect(normaliseAgentPath(".", { allowRoot: true })).toBe(".");
  });

  it.each([
    ["/etc/passwd"],
    ["~/x"],
    ["../outside"],
    ["src/../../outside"],
    ["src\\App.tsx"],
    ["src/\u0000x"],
    ["node_modules/react/index.js"],
    ["dist/index.html"],
    [".git/config"],
    [".env"],
    ["worker/.dev.vars"],
    [".env.local"],
    ["."],
    [""],
  ])("rejects %j", (p) => {
    expect(() => normaliseAgentPath(p)).toThrow(PathError);
  });
});

describe("assertWritable", () => {
  it("allows only the editable folders", () => {
    for (const p of ["src/App.tsx", "shared/site.config.json", "worker/index.ts", "migrations/0002_x.sql", "public/logo.svg", "index.html"]) {
      expect(() => assertWritable(p)).not.toThrow();
    }
  });
  it("blocks config and generated files", () => {
    for (const p of ["package.json", "vite.config.ts", "wrangler.jsonc", "tsconfig.json", "worker/worker-configuration.d.ts", "srcx/a.ts"]) {
      expect(() => assertWritable(p)).toThrow(PathError);
    }
  });
});

describe("isHiddenPath", () => {
  it("flags dependency, build and secret paths", () => {
    expect(isHiddenPath("node_modules/x")).toBe(true);
    expect(isHiddenPath("a/.env.production")).toBe(true);
    expect(isHiddenPath("src/App.tsx")).toBe(false);
  });
});

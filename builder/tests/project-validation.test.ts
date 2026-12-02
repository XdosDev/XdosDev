import { describe, expect, it } from "vitest";
import { createProjectSchema, slugSchema, suggestSlug } from "@/lib/validation/project";

describe("slugSchema", () => {
  it.each(["mama-adas-kitchen", "abc", "shop2go"])("accepts %s", (s) => expect(slugSchema.safeParse(s).success).toBe(true));
  it.each(["ab", "-abc", "abc-", "a--b", "has space", "admin", "www", "x".repeat(41), "ñandu"])("rejects %s", (s) =>
    expect(slugSchema.safeParse(s).success).toBe(false),
  );
  it("lower-cases input", () => expect(slugSchema.parse("MamaAda")).toBe("mamaada"));
});

describe("suggestSlug", () => {
  it("turns a business name into an address", () => {
    expect(suggestSlug("Mama Ada's Kitchen")).toBe("mama-adas-kitchen");
    expect(suggestSlug("  Grace & Mercy Clinic, Ikeja ")).toBe("grace-mercy-clinic-ikeja");
  });
});

describe("createProjectSchema", () => {
  it("requires a template", () => {
    const r = createProjectSchema.safeParse({ name: "Ada Foods", slug: "ada-foods" });
    expect(r.success).toBe(false);
  });
  it("accepts a complete project", () => {
    expect(createProjectSchema.parse({ name: " Ada Foods ", slug: "ada-foods", template: "SHOP" })).toEqual({
      name: "Ada Foods",
      slug: "ada-foods",
      template: "SHOP",
    });
  });
});

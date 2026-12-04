import { describe, expect, it } from "vitest";
import { detectPhotoType, photoLabelSchema, sitePhotoUrl } from "@/lib/validation/photos";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

describe("detectPhotoType", () => {
  it("recognises JPEG, PNG and WebP by their bytes", () => {
    expect(detectPhotoType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe("jpg");
    expect(detectPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe("png");
    expect(detectPhotoType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")))).toBe("webp");
  });
  it("refuses SVG, HTML, GIF and truncated files whatever their name", () => {
    expect(detectPhotoType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(detectPhotoType(new TextEncoder().encode("<html>"))).toBeNull();
    expect(detectPhotoType(bytes(...ascii("GIF89a")))).toBeNull();
    expect(detectPhotoType(bytes(0xff, 0xd8))).toBeNull();
    expect(detectPhotoType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WAVE")))).toBeNull();
  });
});

describe("photoLabelSchema", () => {
  it("trims and requires a short description", () => {
    expect(photoLabelSchema.parse("  Red tote  ")).toBe("Red tote");
    expect(photoLabelSchema.safeParse("x").success).toBe(false);
    expect(photoLabelSchema.safeParse("x".repeat(121)).success).toBe(false);
  });
});

it("builds the site address of a photo", () => expect(sitePhotoUrl("abc.jpg")).toBe("/api/photos/abc.jpg"));

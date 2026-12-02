import { describe, expect, it } from "vitest";
import { generateOtp, hashOtp, verifyOtpHash } from "@/lib/otp";

const SECRET = "test-secret-test-secret-test-secret-123";

describe("otp", () => {
  it("generates 6 digits", () => {
    for (let i = 0; i < 200; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });
  it("verifies the right code only", () => {
    const h = hashOtp("challenge-1", "123456", SECRET);
    expect(verifyOtpHash("challenge-1", "123456", h, SECRET)).toBe(true);
    expect(verifyOtpHash("challenge-1", "654321", h, SECRET)).toBe(false);
  });
  it("binds the code to its challenge", () => {
    const h = hashOtp("challenge-1", "123456", SECRET);
    expect(verifyOtpHash("challenge-2", "123456", h, SECRET)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { maskPhone, normaliseNigerianPhone, phoneSchema } from "@/lib/phone";

describe("normaliseNigerianPhone", () => {
  it.each([
    ["08031234567", "+2348031234567"],
    ["0803 123 4567", "+2348031234567"],
    ["8031234567", "+2348031234567"],
    ["2348031234567", "+2348031234567"],
    ["+234 803 123 4567", "+2348031234567"],
    ["(0703) 123-4567", "+2347031234567"],
    ["09121234567", "+2349121234567"],
  ])("accepts %s", (input, expected) => {
    expect(normaliseNigerianPhone(input)).toBe(expected);
  });

  it.each(["", "12345", "0803123456", "080312345678", "06031234567", "+4478031234567", "abc"])("rejects %s", (input) => {
    expect(normaliseNigerianPhone(input)).toBeNull();
  });
});

describe("phoneSchema", () => {
  it("returns a friendly message for bad numbers", () => {
    const r = phoneSchema.safeParse("123");
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/Nigerian mobile number/);
  });
});

describe("maskPhone", () => {
  it("hides the middle digits", () => {
    expect(maskPhone("+2348031234567")).toBe("+234 803 *** 4567");
  });
});

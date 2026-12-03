import { describe, expect, it } from "vitest";
import { callCostMicros, startOfLagosDay } from "@/lib/services/credits";

describe("callCostMicros", () => {
  it("prices Sonnet 5.5 per million tokens in micro-USD", () => {
    // 1M input ($2) + 100k output ($1) + 1M cache read ($0.10) + 200k cache write ($0.50)
    expect(
      callCostMicros("claude-sonnet-5-5", {
        input_tokens: 1_000_000,
        output_tokens: 100_000,
        cache_read_input_tokens: 1_000_000,
        cache_creation_input_tokens: 200_000,
      }),
    ).toBe(3_600_000);
  });
  it("returns null for a model without a configured price", () => {
    expect(callCostMicros("unknown-model", { input_tokens: 1, output_tokens: 1 })).toBeNull();
  });
});

describe("startOfLagosDay", () => {
  it("is 23:00 UTC the previous evening", () => {
    expect(startOfLagosDay(new Date("2026-12-03T10:00:00Z")).toISOString()).toBe("2026-12-02T23:00:00.000Z");
  });
  it("rolls over at Lagos midnight, not UTC midnight", () => {
    expect(startOfLagosDay(new Date("2026-12-03T23:30:00Z")).toISOString()).toBe("2026-12-03T23:00:00.000Z");
    expect(startOfLagosDay(new Date("2026-12-03T22:59:59Z")).toISOString()).toBe("2026-12-02T23:00:00.000Z");
  });
});

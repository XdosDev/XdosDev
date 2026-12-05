import { describe, expect, it } from "vitest";
import { paysOrderInFull } from "../../templates/shop/worker/lib/payment-check";

/** The shop template's rule for marking an order paid (templates/shop/worker/lib/payment-check.ts). */
describe("shop template: paysOrderInFull", () => {
  const total = 180_000; // ₦1,800

  it("accepts the exact total when the shop bears Paystack's fee", () => {
    expect(paysOrderInFull({ amount: 180_000, requested_amount: 180_000, currency: "NGN" }, total)).toBe(true);
  });

  it("accepts a charge that includes Paystack's fee passed to the customer", () => {
    // Real test payment: ₦1,800 requested, ₦1,827.42 charged (1.5% fee added on top).
    expect(paysOrderInFull({ amount: 182_742, requested_amount: 180_000, currency: "NGN" }, total)).toBe(true);
  });

  it("rejects when Paystack was asked for a different amount than the order total", () => {
    expect(paysOrderInFull({ amount: 182_742, requested_amount: 100_000, currency: "NGN" }, total)).toBe(false);
  });

  it("rejects a charge below the total, other currencies, and payloads without requested_amount that don't match exactly", () => {
    expect(paysOrderInFull({ amount: 179_999, requested_amount: 180_000, currency: "NGN" }, total)).toBe(false);
    expect(paysOrderInFull({ amount: 180_000, requested_amount: 180_000, currency: "USD" }, total)).toBe(false);
    expect(paysOrderInFull({ amount: 182_742, currency: "NGN" }, total)).toBe(false);
    expect(paysOrderInFull({ amount: 180_000, requested_amount: null, currency: "NGN" }, total)).toBe(true);
  });
});

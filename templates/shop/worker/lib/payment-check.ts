/**
 * Whether a successful Paystack transaction pays an order in full.
 *
 * `requested_amount` is the amount this site asked Paystack to charge (set server-side at checkout).
 * When the owner's Paystack account passes its fees to the customer, `amount` is higher than that
 * by the fee, so the order is checked against `requested_amount`; `amount` must still cover the total.
 * Older payloads without `requested_amount` must match the total exactly.
 */
export function paysOrderInFull(tx: { amount: number; requested_amount?: number | null; currency: string }, totalKobo: number): boolean {
  if (tx.currency !== "NGN") return false;
  const requested = typeof tx.requested_amount === "number" ? tx.requested_amount : tx.amount;
  return requested === totalKobo && tx.amount >= totalKobo;
}

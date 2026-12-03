import { z } from "zod";

/**
 * A shop owner's Paystack keys. While Xdosdev is in its demo phase only TEST keys are accepted,
 * so no real money moves through generated sites yet.
 */
export const ALLOW_LIVE_PAYSTACK_KEYS = false;

const keyBody = "[A-Za-z0-9]{20,100}";

export const paystackKeysSchema = z
  .object({
    publicKey: z
      .string()
      .trim()
      .regex(new RegExp(`^pk_(test|live)_${keyBody}$`), "Paste your Paystack public key. It starts with pk_test_."),
    secretKey: z
      .string()
      .trim()
      .regex(new RegExp(`^sk_(test|live)_${keyBody}$`), "Paste your Paystack secret key. It starts with sk_test_."),
  })
  .superRefine((v, ctx) => {
    const pk = v.publicKey.slice(3, 7);
    const sk = v.secretKey.slice(3, 7);
    if (!ALLOW_LIVE_PAYSTACK_KEYS) {
      if (pk === "live") ctx.addIssue({ code: "custom", path: ["publicKey"], message: "Live keys can't be used yet. Use your test public key (pk_test_…)." });
      if (sk === "live") ctx.addIssue({ code: "custom", path: ["secretKey"], message: "Live keys can't be used yet. Use your test secret key (sk_test_…)." });
    }
    if (pk !== sk) ctx.addIssue({ code: "custom", path: ["secretKey"], message: "Both keys must be from the same mode (both test or both live)." });
  });

export type PaystackKeysInput = z.input<typeof paystackKeysSchema>;

export function paymentModeOf(secretKey: string): "TEST" | "LIVE" {
  return secretKey.startsWith("sk_live_") ? "LIVE" : "TEST";
}

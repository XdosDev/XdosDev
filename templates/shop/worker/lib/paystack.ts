/**
 * Minimal Paystack client for the Worker. The secret key comes from the Worker secret
 * PAYSTACK_SECRET_KEY (set by Xdosdev when the site is published) — never from code or config.
 */
const PAYSTACK_API = "https://api.paystack.co";
const TIMEOUT_MS = 15_000;

export class PaystackError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** The fields of a Paystack transaction this site relies on. */
export type PaystackTransaction = {
  id: number;
  reference: string;
  status: string; // "success" | "failed" | "abandoned" | "ongoing" | "pending" | "reversed" …
  amount: number; // kobo actually charged, including Paystack's fee when it's passed to the customer
  /** Kobo this site asked for at checkout (Paystack includes it in verify and webhook payloads). */
  requested_amount?: number | null;
  currency: string;
  paid_at: string | null;
};

async function call<T>(secretKey: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PAYSTACK_API}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${secretKey}`, "content-type": "application/json", ...init?.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new PaystackError("Couldn't reach Paystack.", 502);
  }
  const body = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!res.ok || !body?.status || body.data === undefined) {
    // Paystack's message is safe to log but not shown to customers verbatim.
    console.error("[paystack] request failed", path.split("/").slice(0, 3).join("/"), res.status, body?.message);
    throw new PaystackError(body?.message ?? `Paystack returned HTTP ${res.status}.`, res.status);
  }
  return body.data;
}

export function initializeTransaction(
  secretKey: string,
  input: { email: string; amountKobo: number; reference: string; callbackUrl: string; orderId: string },
) {
  return call<{ authorization_url: string; access_code: string; reference: string }>(secretKey, "/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: { order_id: input.orderId },
    }),
  });
}

export function verifyTransaction(secretKey: string, reference: string) {
  return call<PaystackTransaction>(secretKey, `/transaction/verify/${encodeURIComponent(reference)}`);
}

const encoder = new TextEncoder();

/** Constant-time comparison of two hex strings. */
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Paystack signs each webhook body with HMAC-SHA512 using the secret key (header x-paystack-signature). */
export async function isValidWebhookSignature(secretKey: string, rawBody: string, signature: string | undefined): Promise<boolean> {
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secretKey), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqualHex(expected, signature.toLowerCase());
}

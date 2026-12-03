import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { ApiError } from "@/lib/api";
import { encryptSecret } from "@/lib/secrets";
import { paymentModeOf } from "@/lib/validation/payments";

/** What any API may return about a project's payment keys. Never the secret key. */
export const paymentSettingsSelect = {
  mode: true,
  publicKey: true,
  secretKeyLast4: true,
  updatedAt: true,
  updatedBy: { select: { phone: true } },
} as const;

export function paymentKeysStorageReady(): boolean {
  return Boolean(env().SECRETS_ENCRYPTION_KEY);
}

const PAYSTACK_TIMEOUT_MS = 8_000;

/**
 * Asks Paystack whether the secret key works, with a read-only call that creates nothing
 * (list one transaction). The key is sent only to api.paystack.co.
 */
export async function checkPaystackSecretKey(secretKey: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  let res: Response;
  try {
    res = await fetchImpl("https://api.paystack.co/transaction?perPage=1", {
      headers: { authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(PAYSTACK_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError("SERVICE_UNAVAILABLE", "We couldn't reach Paystack to check your key. Please try again in a minute.");
  }
  if (res.status === 401 || res.status === 403) {
    throw new ApiError("VALIDATION_ERROR", "Paystack didn't accept this secret key. Copy it again from Paystack → Settings → API Keys.", {
      fieldErrors: { secretKey: ["Paystack didn't accept this secret key."] },
    });
  }
  if (!res.ok) throw new ApiError("SERVICE_UNAVAILABLE", "Paystack couldn't check your key right now. Please try again in a minute.");
}

export async function getPaymentSettings(projectId: string) {
  return prisma.projectPaymentSettings.findUnique({ where: { projectId }, select: paymentSettingsSelect });
}

/** Encrypts and prepares the row data. The plaintext secret never leaves this function. */
export function sealPaystackKeys(projectId: string, input: { publicKey: string; secretKey: string }) {
  const key = env().SECRETS_ENCRYPTION_KEY;
  if (!key) throw new ApiError("SERVICE_UNAVAILABLE", "Saving payment keys isn't set up on Xdosdev yet. Please contact support.");
  return {
    mode: paymentModeOf(input.secretKey),
    publicKey: input.publicKey,
    secretKeyCiphertext: encryptSecret(input.secretKey, projectId, key),
    secretKeyLast4: input.secretKey.slice(-4),
  };
}

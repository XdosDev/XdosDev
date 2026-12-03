import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encryption at rest for customer secrets (Paystack secret keys): AES-256-GCM.
 * Format: "v1.<iv b64url>.<auth tag b64url>.<ciphertext b64url>".
 * `context` (e.g. the project id) is bound as additional authenticated data, so a ciphertext
 * copied onto another project's row fails to decrypt.
 */
const VERSION = "v1";

export class SecretsError extends Error {}

function keyFrom(hexKey: string | undefined): Buffer {
  if (!hexKey || !/^[0-9a-fA-F]{64}$/.test(hexKey)) throw new SecretsError("Encryption key is not configured.");
  return Buffer.from(hexKey, "hex");
}

export function encryptSecret(plaintext: string, context: string, hexKey: string | undefined): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(hexKey), iv);
  cipher.setAAD(Buffer.from(context, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptSecret(payload: string, context: string, hexKey: string | undefined): string {
  const [version, iv, tag, ct] = payload.split(".");
  if (version !== VERSION || !iv || !tag || ct === undefined) throw new SecretsError("Unrecognised secret format.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyFrom(hexKey), Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
  } catch (e) {
    if (e instanceof SecretsError) throw e;
    throw new SecretsError("Secret could not be decrypted.");
  }
}

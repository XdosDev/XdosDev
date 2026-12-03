import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, SecretsError } from "@/lib/secrets";
import { paystackKeysSchema } from "@/lib/validation/payments";
import { checkPaystackSecretKey } from "@/lib/services/payments";
import { ApiError } from "@/lib/api";

const KEY = randomBytes(32).toString("hex");
const SK = "sk_test_" + "a1".repeat(20);
const PK = "pk_test_" + "b2".repeat(20);

describe("secret encryption", () => {
  it("round-trips and doesn't contain the plaintext", () => {
    const sealed = encryptSecret(SK, "project-1", KEY);
    expect(sealed).not.toContain(SK);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(decryptSecret(sealed, "project-1", KEY)).toBe(SK);
  });
  it("uses a fresh IV every time", () => expect(encryptSecret(SK, "p", KEY)).not.toBe(encryptSecret(SK, "p", KEY)));
  it("refuses a ciphertext moved to another project", () => {
    expect(() => decryptSecret(encryptSecret(SK, "project-1", KEY), "project-2", KEY)).toThrow(SecretsError);
  });
  it("refuses a tampered ciphertext", () => {
    const parts = encryptSecret(SK, "p", KEY).split(".");
    parts[3] = Buffer.from("x" + Buffer.from(parts[3]!, "base64url").toString("latin1").slice(1), "latin1").toString("base64url");
    expect(() => decryptSecret(parts.join("."), "p", KEY)).toThrow(SecretsError);
  });
  it("refuses the wrong key and a missing key", () => {
    const sealed = encryptSecret(SK, "p", KEY);
    expect(() => decryptSecret(sealed, "p", randomBytes(32).toString("hex"))).toThrow(SecretsError);
    expect(() => encryptSecret(SK, "p", undefined)).toThrow(SecretsError);
  });
});

describe("paystackKeysSchema", () => {
  it("accepts a matching test pair and trims", () => {
    expect(paystackKeysSchema.parse({ publicKey: ` ${PK} `, secretKey: SK })).toEqual({ publicKey: PK, secretKey: SK });
  });
  it("refuses live keys for now", () => {
    const r = paystackKeysSchema.safeParse({ publicKey: PK.replace("test", "live"), secretKey: SK.replace("test", "live") });
    expect(r.success).toBe(false);
  });
  it("refuses swapped or malformed keys", () => {
    expect(paystackKeysSchema.safeParse({ publicKey: SK, secretKey: PK }).success).toBe(false);
    expect(paystackKeysSchema.safeParse({ publicKey: PK, secretKey: "sk_test_short" }).success).toBe(false);
    expect(paystackKeysSchema.safeParse({ publicKey: PK, secretKey: SK + "!" }).success).toBe(false);
  });
});

describe("checkPaystackSecretKey", () => {
  const fake = (status: number) => (async () => new Response("{}", { status })) as unknown as typeof fetch;
  it("passes when Paystack accepts the key", async () => {
    await expect(checkPaystackSecretKey(SK, fake(200))).resolves.toBeUndefined();
  });
  it("reports a rejected key as a field error", async () => {
    const err = await checkPaystackSecretKey(SK, fake(401)).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("VALIDATION_ERROR");
  });
  it("reports Paystack being down as unavailable", async () => {
    const down = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(((await checkPaystackSecretKey(SK, down).catch((e) => e)) as ApiError).code).toBe("SERVICE_UNAVAILABLE");
    expect(((await checkPaystackSecretKey(SK, fake(500)).catch((e) => e)) as ApiError).code).toBe("SERVICE_UNAVAILABLE");
  });
  it("sends the key only to api.paystack.co", async () => {
    let url = "";
    await checkPaystackSecretKey(SK, (async (u: string) => {
      url = u;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch);
    expect(new URL(url).host).toBe("api.paystack.co");
  });
});

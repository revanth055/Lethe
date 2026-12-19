import { generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
import type { ErasureReceiptPayload, SignedErasureReceipt } from "../types.js";

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`).join(",")}}`;
}

export class ReceiptSigner {
  readonly #privateKey: KeyObject;
  public readonly publicKeyPem: string;
  public readonly keyId: string;

  constructor(keyId = "lethe-ed25519-v1") {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    this.#privateKey = privateKey;
    this.publicKeyPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    this.keyId = keyId;
  }

  signReceipt(payload: ErasureReceiptPayload): SignedErasureReceipt {
    const canonicalBytes = Buffer.from(canonicalize(payload), "utf8");
    const sig = sign(null, canonicalBytes, this.#privateKey);
    return {
      payload,
      algorithm: "ed25519",
      keyId: this.keyId,
      publicKeyPem: this.publicKeyPem,
      signatureBase64: sig.toString("base64")
    };
  }
}

/**
 * FR5: Offline verification of a signed erasure receipt using only the Ed25519 public key.
 */
export function verifyErasureReceipt(
  receipt: SignedErasureReceipt,
  publicKeyPem: string = receipt.publicKeyPem
): boolean {
  try {
    const canonicalBytes = Buffer.from(canonicalize(receipt.payload), "utf8");
    const sigBytes = Buffer.from(receipt.signatureBase64, "base64");
    return verify(null, canonicalBytes, publicKeyPem, sigBytes);
  } catch {
    return false;
  }
}

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { EncryptedBlob, SubjectKeyRecord } from "../types.js";

export class KeyDestroyedError extends Error {
  constructor(subjectId: string) {
    super(`Subject data-encryption key for "${subjectId}" has been destroyed. Ciphertext is permanently unreadable.`);
    this.name = "KeyDestroyedError";
  }
}

function aesGcmEncrypt(plaintext: Buffer, key: Buffer, aad?: string): EncryptedBlob {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  if (aad) cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: "aes-256-gcm",
    ivBase64: iv.toString("base64"),
    tagBase64: tag.toString("base64"),
    ciphertextBase64: encrypted.toString("base64")
  };
}

function aesGcmDecrypt(blob: EncryptedBlob, key: Buffer, aad?: string): Buffer {
  const iv = Buffer.from(blob.ivBase64, "base64");
  const tag = Buffer.from(blob.tagBase64, "base64");
  const ciphertext = Buffer.from(blob.ciphertextBase64, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  if (aad) decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Encapsulated Key Management Module.
 * Plaintext DEKs and the KEK never leave this class.
 * MVP uses an environment KEK (LETHE_KEK_HEX); production deployments should back this with a managed KMS.
 */
export class KeyManagementModule {
  readonly #kek: Buffer;
  readonly #subjects = new Map<string, SubjectKeyRecord>();

  constructor(kekHex?: string) {
    const rawHex = kekHex ?? process.env.LETHE_KEK_HEX;
    if (rawHex && /^[0-9a-fA-F]{64}$/.test(rawHex)) {
      this.#kek = Buffer.from(rawHex, "hex");
    } else if (rawHex) {
      this.#kek = createHash("sha256").update(rawHex, "utf8").digest();
    } else {
      this.#kek = randomBytes(32);
    }
  }

  private subjectKey(tenantId: string, subjectId: string): string {
    return `${tenantId}::${subjectId}`;
  }

  private getOrCreateWrappedDek(tenantId: string, subjectId: string): SubjectKeyRecord {
    const k = this.subjectKey(tenantId, subjectId);
    const existing = this.#subjects.get(k);
    if (existing) {
      if (existing.dekDestroyedAt || !existing.wrappedDek) {
        throw new KeyDestroyedError(subjectId);
      }
      return existing;
    }

    const dek = randomBytes(32);
    const wrappedDek = aesGcmEncrypt(dek, this.#kek, `dek:${tenantId}:${subjectId}`);
    dek.fill(0);

    const record: SubjectKeyRecord = {
      id: subjectId,
      tenantId,
      wrappedDek,
      dekDestroyedAt: null
    };
    this.#subjects.set(k, record);
    return record;
  }

  private unwrapDekInternal(record: SubjectKeyRecord): Buffer {
    if (!record.wrappedDek || record.dekDestroyedAt) {
      throw new KeyDestroyedError(record.id);
    }
    return aesGcmDecrypt(record.wrappedDek, this.#kek, `dek:${record.tenantId}:${record.id}`);
  }

  encryptForSubject(tenantId: string, subjectId: string, plaintext: string): EncryptedBlob {
    const record = this.getOrCreateWrappedDek(tenantId, subjectId);
    const dek = this.unwrapDekInternal(record);
    try {
      return aesGcmEncrypt(Buffer.from(plaintext, "utf8"), dek, `mem:${tenantId}:${subjectId}`);
    } finally {
      dek.fill(0);
    }
  }

  decryptForSubject(tenantId: string, subjectId: string, blob: EncryptedBlob): string {
    const record = this.#subjects.get(this.subjectKey(tenantId, subjectId));
    if (!record || !record.wrappedDek || record.dekDestroyedAt) {
      throw new KeyDestroyedError(subjectId);
    }
    const dek = this.unwrapDekInternal(record);
    try {
      return aesGcmDecrypt(blob, dek, `mem:${tenantId}:${subjectId}`).toString("utf8");
    } finally {
      dek.fill(0);
    }
  }

  /**
   * FR3 & FR6: Permanently destroys the wrapped DEK for the subject.
   * Any backup ciphertext encrypted under that DEK can no longer be decrypted.
   */
  destroySubjectKey(tenantId: string, subjectId: string): { destroyed: boolean; dekDestroyedAt: string } {
    const k = this.subjectKey(tenantId, subjectId);
    const now = new Date().toISOString();
    const existing = this.#subjects.get(k);
    if (existing) {
      if (existing.dekDestroyedAt) {
        return { destroyed: true, dekDestroyedAt: existing.dekDestroyedAt };
      }
      existing.wrappedDek = null;
      existing.dekDestroyedAt = now;
      return { destroyed: true, dekDestroyedAt: now };
    }
    this.#subjects.set(k, {
      id: subjectId,
      tenantId,
      wrappedDek: null,
      dekDestroyedAt: now
    });
    return { destroyed: true, dekDestroyedAt: now };
  }

  listSubjectKeyStates(tenantId?: string): Array<{
    subjectId: string;
    tenantId: string;
    hasActiveKey: boolean;
    dekDestroyedAt: string | null;
  }> {
    const out: Array<{
      subjectId: string;
      tenantId: string;
      hasActiveKey: boolean;
      dekDestroyedAt: string | null;
    }> = [];
    for (const rec of this.#subjects.values()) {
      if (tenantId && rec.tenantId !== tenantId) continue;
      out.push({
        subjectId: rec.id,
        tenantId: rec.tenantId,
        hasActiveKey: Boolean(rec.wrappedDek && !rec.dekDestroyedAt),
        dekDestroyedAt: rec.dekDestroyedAt
      });
    }
    return out;
  }

  hashSubjectIdentifier(tenantId: string, subjectId: string): string {
    return createHash("sha256").update(`${tenantId}:${subjectId}`, "utf8").digest("hex");
  }
}

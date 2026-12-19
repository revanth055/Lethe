import { createHmac } from "node:crypto";
import type { StoredMemoryRecord } from "../types.js";
import type { AdapterSearchMatch, MemoryStoreAdapter } from "./interface.js";

interface IndexedEntry {
  record: StoredMemoryRecord;
  hashedTokens: Set<string>;
}

/**
 * Search Index Adapter (FTS5-style inverted token index with blind token hashing).
 * Stores hashed tokens per subject rather than plaintext bodies so index inspection does not leak raw text.
 */
export class SearchIndexAdapter implements MemoryStoreAdapter {
  public readonly name = "search_index";
  public readonly kind = "search" as const;
  public readonly verificationScope = "Full subject scan of inverted token index entries";

  private entries = new Map<string, IndexedEntry>();
  private readonly blindSalt: string;

  constructor(blindSalt = "lethe-search-index-salt-v1") {
    this.blindSalt = blindSalt;
  }

  private blindToken(tenantId: string, subjectId: string, token: string): string {
    return createHmac("sha256", this.blindSalt)
      .update(`${tenantId}:${subjectId}:${token.toLowerCase()}`)
      .digest("hex")
      .slice(0, 24);
  }

  async write(record: StoredMemoryRecord, indexTokens: string[] = []): Promise<void> {
    const hashed = new Set<string>();
    for (const t of indexTokens) {
      hashed.add(this.blindToken(record.tenantId, record.subjectId, t));
    }
    this.entries.set(`${record.tenantId}::${record.id}`, {
      record: { ...record },
      hashedTokens: hashed
    });
  }

  async deleteById(tenantId: string, memoryId: string): Promise<boolean> {
    return this.entries.delete(`${tenantId}::${memoryId}`);
  }

  async readBySubject(tenantId: string, subjectId: string, namespace?: string): Promise<StoredMemoryRecord[]> {
    const out: StoredMemoryRecord[] = [];
    for (const item of this.entries.values()) {
      if (item.record.tenantId !== tenantId || item.record.subjectId !== subjectId) continue;
      if (namespace && item.record.namespace !== namespace) continue;
      out.push({ ...item.record });
    }
    return out;
  }

  async searchByTokens(tenantId: string, subjectId: string, queryTokens: string[]): Promise<AdapterSearchMatch[]> {
    const hashedQuery = queryTokens.map((t) => this.blindToken(tenantId, subjectId, t));
    const matches: AdapterSearchMatch[] = [];

    for (const item of this.entries.values()) {
      if (item.record.tenantId !== tenantId || item.record.subjectId !== subjectId) continue;
      let hits = 0;
      for (const hq of hashedQuery) {
        if (item.hashedTokens.has(hq)) hits++;
      }
      if (hits > 0 && hits === hashedQuery.length) {
        matches.push({ memoryId: item.record.id, score: hits });
      }
    }

    return matches.sort((a, b) => b.score - a.score);
  }

  async eraseSubject(tenantId: string, subjectId: string): Promise<number> {
    let deleted = 0;
    for (const [key, item] of this.entries.entries()) {
      if (item.record.tenantId === tenantId && item.record.subjectId === subjectId) {
        this.entries.delete(key);
        deleted++;
      }
    }
    return deleted;
  }

  async countForSubject(tenantId: string, subjectId: string): Promise<number> {
    let count = 0;
    for (const item of this.entries.values()) {
      if (item.record.tenantId === tenantId && item.record.subjectId === subjectId) count++;
    }
    return count;
  }

  async sweepExpired(nowIso: string): Promise<Array<{ tenantId: string; subjectId: string; memoryId: string }>> {
    const expired: Array<{ tenantId: string; subjectId: string; memoryId: string }> = [];
    for (const [key, item] of this.entries.entries()) {
      if (item.record.expiresAt <= nowIso) {
        this.entries.delete(key);
        expired.push({
          tenantId: item.record.tenantId,
          subjectId: item.record.subjectId,
          memoryId: item.record.id
        });
      }
    }
    return expired;
  }

  async totalCount(): Promise<number> {
    return this.entries.size;
  }
}

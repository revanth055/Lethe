import type { StoredMemoryRecord } from "../types.js";
import type { MemoryStoreAdapter } from "./interface.js";

interface CacheEntry {
  record: StoredMemoryRecord;
  cachedUntilMs: number;
}

/**
 * In-memory TTL Cache Adapter.
 * Bounds cached items by both cache TTL and the memory's own expiresAt timestamp.
 */
export class TtlCacheAdapter implements MemoryStoreAdapter {
  public readonly name = "ttl_cache";
  public readonly kind = "cache" as const;
  public readonly verificationScope = "In-process cache key scan for tenant_id + subject_id";

  private cache = new Map<string, CacheEntry>();

  constructor(private readonly defaultTtlMs = 5 * 60 * 1000) {}

  private pruneStale(nowMs = Date.now()): void {
    for (const [k, entry] of this.cache.entries()) {
      if (entry.cachedUntilMs <= nowMs) {
        this.cache.delete(k);
      }
    }
  }

  async write(record: StoredMemoryRecord): Promise<void> {
    const expiresMs = Date.parse(record.expiresAt);
    const ttlBound = Date.now() + this.defaultTtlMs;
    const cachedUntilMs = Number.isNaN(expiresMs) ? ttlBound : Math.min(ttlBound, expiresMs);
    this.cache.set(`${record.tenantId}::${record.id}`, {
      record: { ...record },
      cachedUntilMs
    });
  }

  async deleteById(tenantId: string, memoryId: string): Promise<boolean> {
    return this.cache.delete(`${tenantId}::${memoryId}`);
  }

  async readBySubject(tenantId: string, subjectId: string, namespace?: string): Promise<StoredMemoryRecord[]> {
    this.pruneStale();
    const out: StoredMemoryRecord[] = [];
    for (const entry of this.cache.values()) {
      if (entry.record.tenantId !== tenantId || entry.record.subjectId !== subjectId) continue;
      if (namespace && entry.record.namespace !== namespace) continue;
      out.push({ ...entry.record });
    }
    return out;
  }

  async eraseSubject(tenantId: string, subjectId: string): Promise<number> {
    let deleted = 0;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.record.tenantId === tenantId && entry.record.subjectId === subjectId) {
        this.cache.delete(key);
        deleted++;
      }
    }
    return deleted;
  }

  async countForSubject(tenantId: string, subjectId: string): Promise<number> {
    this.pruneStale();
    let count = 0;
    for (const entry of this.cache.values()) {
      if (entry.record.tenantId === tenantId && entry.record.subjectId === subjectId) count++;
    }
    return count;
  }

  async sweepExpired(nowIso: string): Promise<Array<{ tenantId: string; subjectId: string; memoryId: string }>> {
    const nowMs = Date.parse(nowIso);
    const expired: Array<{ tenantId: string; subjectId: string; memoryId: string }> = [];
    for (const [key, entry] of this.cache.entries()) {
      if (entry.record.expiresAt <= nowIso || entry.cachedUntilMs <= nowMs) {
        this.cache.delete(key);
        expired.push({
          tenantId: entry.record.tenantId,
          subjectId: entry.record.subjectId,
          memoryId: entry.record.id
        });
      }
    }
    return expired;
  }

  async totalCount(): Promise<number> {
    this.pruneStale();
    return this.cache.size;
  }
}

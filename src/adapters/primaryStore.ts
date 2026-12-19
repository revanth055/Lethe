import type { Pool } from "pg";
import type { StoredMemoryRecord } from "../types.js";
import type { MemoryStoreAdapter } from "./interface.js";

/**
 * Local primary store implementation (default for SQLite/local mode and fast Vitest runs).
 */
export class LocalPrimaryAdapter implements MemoryStoreAdapter {
  public readonly name = "primary_store";
  public readonly kind = "primary" as const;
  public readonly verificationScope = "Direct table scan on memories(tenant_id, subject_id)";

  private rows = new Map<string, StoredMemoryRecord>();

  async write(record: StoredMemoryRecord): Promise<void> {
    this.rows.set(`${record.tenantId}::${record.id}`, { ...record });
  }

  async deleteById(tenantId: string, memoryId: string): Promise<boolean> {
    return this.rows.delete(`${tenantId}::${memoryId}`);
  }

  async readBySubject(tenantId: string, subjectId: string, namespace?: string): Promise<StoredMemoryRecord[]> {
    const out: StoredMemoryRecord[] = [];
    for (const row of this.rows.values()) {
      if (row.tenantId !== tenantId || row.subjectId !== subjectId) continue;
      if (namespace && row.namespace !== namespace) continue;
      out.push({ ...row });
    }
    return out;
  }

  async eraseSubject(tenantId: string, subjectId: string): Promise<number> {
    let deleted = 0;
    for (const [key, row] of this.rows.entries()) {
      if (row.tenantId === tenantId && row.subjectId === subjectId) {
        this.rows.delete(key);
        deleted++;
      }
    }
    return deleted;
  }

  async countForSubject(tenantId: string, subjectId: string): Promise<number> {
    let count = 0;
    for (const row of this.rows.values()) {
      if (row.tenantId === tenantId && row.subjectId === subjectId) count++;
    }
    return count;
  }

  async sweepExpired(nowIso: string): Promise<Array<{ tenantId: string; subjectId: string; memoryId: string }>> {
    const expired: Array<{ tenantId: string; subjectId: string; memoryId: string }> = [];
    for (const [key, row] of this.rows.entries()) {
      if (row.expiresAt <= nowIso) {
        this.rows.delete(key);
        expired.push({ tenantId: row.tenantId, subjectId: row.subjectId, memoryId: row.id });
      }
    }
    return expired;
  }

  async totalCount(): Promise<number> {
    return this.rows.size;
  }
}

/**
 * PostgreSQL primary store adapter backed by db/schema.sql.
 */
export class PostgresPrimaryAdapter implements MemoryStoreAdapter {
  public readonly name = "postgres_primary";
  public readonly kind = "primary" as const;
  public readonly verificationScope = "Direct SELECT COUNT(*) on Postgres memories table";

  constructor(private readonly pool: Pool) {}

  async write(record: StoredMemoryRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO memories (id, tenant_id, subject_id, namespace, purpose, body_ciphertext, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         body_ciphertext = EXCLUDED.body_ciphertext,
         expires_at = EXCLUDED.expires_at`,
      [
        record.id,
        record.tenantId,
        record.subjectId,
        record.namespace,
        record.purpose,
        JSON.stringify(record.bodyCiphertext),
        record.createdAt,
        record.expiresAt
      ]
    );
  }

  async deleteById(tenantId: string, memoryId: string): Promise<boolean> {
    const res = await this.pool.query(
      "DELETE FROM memories WHERE tenant_id = $1 AND id = $2",
      [tenantId, memoryId]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async readBySubject(tenantId: string, subjectId: string, namespace?: string): Promise<StoredMemoryRecord[]> {
    const sql = namespace
      ? "SELECT * FROM memories WHERE tenant_id = $1 AND subject_id = $2 AND namespace = $3"
      : "SELECT * FROM memories WHERE tenant_id = $1 AND subject_id = $2";
    const params = namespace ? [tenantId, subjectId, namespace] : [tenantId, subjectId];
    const res = await this.pool.query(sql, params);
    return res.rows.map((r) => ({
      id: r.id as string,
      tenantId: r.tenant_id as string,
      subjectId: r.subject_id as string,
      namespace: r.namespace as string,
      purpose: r.purpose as string,
      bodyCiphertext: JSON.parse(r.body_ciphertext as string),
      createdAt: r.created_at as string,
      expiresAt: r.expires_at as string
    }));
  }

  async eraseSubject(tenantId: string, subjectId: string): Promise<number> {
    const res = await this.pool.query(
      "DELETE FROM memories WHERE tenant_id = $1 AND subject_id = $2",
      [tenantId, subjectId]
    );
    return res.rowCount ?? 0;
  }

  async countForSubject(tenantId: string, subjectId: string): Promise<number> {
    const res = await this.pool.query(
      "SELECT COUNT(*)::int AS cnt FROM memories WHERE tenant_id = $1 AND subject_id = $2",
      [tenantId, subjectId]
    );
    return (res.rows[0]?.cnt as number) ?? 0;
  }

  async sweepExpired(nowIso: string): Promise<Array<{ tenantId: string; subjectId: string; memoryId: string }>> {
    const res = await this.pool.query(
      "DELETE FROM memories WHERE expires_at <= $1 RETURNING id, tenant_id, subject_id",
      [nowIso]
    );
    return res.rows.map((r) => ({
      tenantId: r.tenant_id as string,
      subjectId: r.subject_id as string,
      memoryId: r.id as string
    }));
  }

  async totalCount(): Promise<number> {
    const res = await this.pool.query("SELECT COUNT(*)::int AS cnt FROM memories");
    return (res.rows[0]?.cnt as number) ?? 0;
  }
}

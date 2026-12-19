import type { StoredMemoryRecord } from "../types.js";

export interface AdapterSearchMatch {
  memoryId: string;
  score: number;
}

export interface MemoryStoreAdapter {
  readonly name: string;
  readonly kind: "primary" | "search" | "cache";
  readonly verificationScope: string;

  write(record: StoredMemoryRecord, indexTokens?: string[]): Promise<void>;
  deleteById(tenantId: string, memoryId: string): Promise<boolean>;
  readBySubject(tenantId: string, subjectId: string, namespace?: string): Promise<StoredMemoryRecord[]>;
  searchByTokens?(tenantId: string, subjectId: string, queryTokens: string[]): Promise<AdapterSearchMatch[]>;
  eraseSubject(tenantId: string, subjectId: string): Promise<number>;
  countForSubject(tenantId: string, subjectId: string): Promise<number>;
  sweepExpired(nowIso: string): Promise<Array<{ tenantId: string; subjectId: string; memoryId: string }>>;
  totalCount(): Promise<number>;
}

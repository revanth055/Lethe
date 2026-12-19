export * from "./types.js";
export { KeyManagementModule, KeyDestroyedError } from "./crypto/kms.js";
export { ReceiptSigner, verifyErasureReceipt } from "./crypto/receipts.js";
export { AuditLogChain, computeAuditHash, verifyAuditEntries } from "./audit/hashChain.js";
export type { MemoryStoreAdapter, AdapterSearchMatch } from "./adapters/interface.js";
export { LocalPrimaryAdapter, PostgresPrimaryAdapter } from "./adapters/primaryStore.js";
export { SearchIndexAdapter } from "./adapters/searchIndex.js";
export { TtlCacheAdapter } from "./adapters/ttlCache.js";
export {
  LetheStore,
  ConsentRefusedError,
  AuthorizationError,
  ErasureVerificationError
} from "./engine/lethe.js";

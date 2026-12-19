# Lethe

An agent memory store with consent, retention rules, and verified erasure across every copy.

## What is included

1. **Memory API (`src/engine/lethe.ts`)**: `write`, `read`, `search`, and `delete` scoped by `tenant_id`, `subject_id`, `namespace`, `purpose`, and `expires_at`. Partial writes across adapters roll back cleanly (FR1).
2. **Three registered store adapters (`src/adapters/`)**: Primary store (`LocalPrimaryAdapter` and `PostgresPrimaryAdapter`), blind-token search index (`SearchIndexAdapter`), and TTL cache (`TtlCacheAdapter`).
3. **Per-subject envelope encryption (`src/crypto/kms.ts`)**: AES-256-GCM via built-in `node:crypto`. Plaintext DEKs never leave `KeyManagementModule`. Destroying a subject's DEK renders backup ciphertexts unreadable without rewriting backups (FR3, FR6).
4. **Purpose-based consent and retention sweeper**: `read` and `search` enforce active consent and non-expired TTLs (FR2). `sweepExpiredMemories()` removes expired rows across every adapter and logs each deletion.
5. **Resumable erasure and Ed25519 receipts (`src/crypto/receipts.ts`)**: Admin-authenticated erasure fans out to all adapters, runs a post-delete verification pass that fails the job if any row remains (FR4), destroys the subject DEK, and emits an Ed25519-signed receipt verifiable offline (FR5).
6. **Hash-chained audit log (`src/audit/hashChain.ts`)**: SHA-256 append-only chain verified end to end with `npm run verify:audit` (FR7).
7. **Full-stack API server and React dashboard (`src/server/`, `dashboard/`)**: Live console for managing memories, consents, retention sweeps, verified erasures, receipt verification, and audit-chain checks.

## Quick start

```bash
npm install
npm test
npm run demo
npm run verify:audit
```

### Run the full-stack API server and web console

```bash
# Terminal 1: Start Lethe API server on http://127.0.0.1:8790
npm run server

# Terminal 2: Start React + Vite dashboard on http://127.0.0.1:5175
cd dashboard && npm install && npm run dev
```

## Documentation

- `docs/THREAT_MODEL.md`: Cryptographic boundaries, adapter verification scopes, and explicit unverified third-party gaps.
- `docs/LEGAL_LIMITS.md`: Scope boundary and legal compliance disclaimer.

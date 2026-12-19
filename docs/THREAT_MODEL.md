# Lethe Threat Model and Stated Gaps

## Cryptographic Controls

- **Envelope encryption:** Every subject receives a unique 256-bit AES-GCM Data Encryption Key (DEK) wrapped by a Key Encryption Key (KEK). Memory bodies are encrypted with the subject DEK before reaching any store adapter.
- **Crypto-shredding backups:** When `erase()` completes, the subject's wrapped DEK is permanently deleted and `dek_destroyed_at` is recorded. Offline database backups containing old ciphertexts cannot be decrypted once the DEK is gone.
- **Receipt integrity:** Erasure receipts are canonicalized and signed with Ed25519 (`node:crypto`). Anyone holding the public key can verify a receipt offline.
- **Audit tamper evidence:** Every write, read, consent update, sweep, and erasure step appends to a SHA-256 hash chain.

## Explicit Gaps and MVP Limits

1. **Environment KEK in MVP:** The MVP reads `LETHE_KEK_HEX` from the environment (or generates an ephemeral key in dev mode). Production deployments must wrap subject DEKs with a managed KMS (such as AWS KMS, GCP KMS, or Vault Transit) with hardware-backed access controls.
2. **Third-party caches, logs, and LLM providers outside Lethe:** Lethe can only erase and verify stores registered through `MemoryStoreAdapter`. If your application copies decrypted memory text into application logs, third-party observability tools, CDN caches, or external LLM provider retention logs, Lethe cannot delete or verify those copies.
3. **Storage lifecycle, not retrieval quality:** Lethe governs consent, TTL retention, encryption, and erasure. Ranking quality and semantic retrieval belong in the caller's application layer.

-- Lethe PostgreSQL and SQLite-compatible core schema

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  wrapped_dek TEXT,
  dek_destroyed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_subjects_tenant ON subjects (tenant_id, id);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  namespace TEXT NOT NULL,
  purpose TEXT NOT NULL,
  body_ciphertext TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_memories_subject ON memories (tenant_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_memories_expires ON memories (expires_at);

CREATE TABLE IF NOT EXISTS consents (
  tenant_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  granted_at TEXT NOT NULL,
  revoked_at TEXT,
  PRIMARY KEY (tenant_id, subject_id, purpose)
);

CREATE TABLE IF NOT EXISTS erasure_jobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  failure_reason TEXT
);

CREATE TABLE IF NOT EXISTS erasure_steps (
  job_id TEXT NOT NULL REFERENCES erasure_jobs(id) ON DELETE CASCADE,
  adapter TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'deleted', 'verified', 'failed')),
  deleted_count INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  detail TEXT,
  PRIMARY KEY (job_id, adapter)
);

CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  event TEXT NOT NULL,
  payload TEXT NOT NULL,
  at TEXT NOT NULL
);

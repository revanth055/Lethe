import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { verifyAuditEntries } from "./hashChain.js";
import type { AuditEntry } from "../types.js";

const target = process.argv[2] ?? process.env.LETHE_AUDIT_FILE ?? path.resolve(".lethe-audit.jsonl");

if (!existsSync(target)) {
  console.error(`Audit log file not found: ${target}`);
  console.error("Run 'npm run demo' or 'npm run server' first, or pass a JSONL path as argument.");
  process.exit(1);
}

const lines = readFileSync(target, "utf8").split(/\r?\n/).filter(Boolean);
const entries = lines.map((line) => JSON.parse(line) as AuditEntry);
const result = verifyAuditEntries(entries);

console.log(JSON.stringify(result, null, 2));
process.exit(result.valid ? 0 : 2);

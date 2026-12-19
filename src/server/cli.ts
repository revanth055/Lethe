import path from "node:path";
import { createSeededLetheStore } from "./seed.js";
import { createLetheHttpServer } from "./api.js";

const port = Number(process.env.LETHE_PORT ?? 8790);
const auditFile = process.env.LETHE_AUDIT_FILE ?? path.resolve(".lethe-audit.jsonl");

const store = await createSeededLetheStore(auditFile);
const server = createLetheHttpServer(store);

server.listen(port, () => {
  console.log(`[lethe] API server listening on http://127.0.0.1:${port}`);
  console.log(`[lethe] Audit hash chain persisted to ${auditFile}`);
});

import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { ActorContext, ActorRole, SignedErasureReceipt } from "../types.js";
import {
  AuthorizationError,
  ConsentRefusedError,
  ErasureVerificationError,
  type LetheStore
} from "../engine/lethe.js";
import { verifyErasureReceipt } from "../crypto/receipts.js";

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,x-lethe-role,x-lethe-actor,authorization"
  });
  res.end(JSON.stringify(body));
}

function resolveActor(req: IncomingMessage): ActorContext {
  const roleHeader = (req.headers["x-lethe-role"] as string | undefined) ?? "admin";
  const role: ActorRole =
    roleHeader === "admin" || roleHeader === "service" || roleHeader === "viewer"
      ? roleHeader
      : "viewer";
  const actorId = (req.headers["x-lethe-actor"] as string | undefined) ?? `console_${role}`;
  return { actorId, role };
}

export function createLetheHttpServer(store: LetheStore): http.Server {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const actor = resolveActor(req);

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
        "access-control-allow-headers": "content-type,x-lethe-role,x-lethe-actor,authorization"
      });
      res.end();
      return;
    }

    try {
      if (req.method === "GET" && url.pathname === "/health") {
        sendJson(res, 200, {
          status: "ok",
          adapters: store.adapters.map((a) => a.name),
          receiptKeyId: store.signer.keyId
        });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/overview") {
        const tenantId = url.searchParams.get("tenantId") ?? "acme_ops";
        const adapterStats = await Promise.all(
          store.adapters.map(async (a) => ({
            name: a.name,
            kind: a.kind,
            verificationScope: a.verificationScope,
            rowCount: await a.totalCount()
          }))
        );
        const memoriesMeta = await store.inspectPrimaryMetadata(tenantId);
        sendJson(res, 200, {
          tenantId,
          publicKeyPem: store.signer.publicKeyPem,
          keyId: store.signer.keyId,
          subjects: store.kms.listSubjectKeyStates(tenantId),
          consents: store.listConsents(tenantId),
          memoriesMeta,
          adapters: adapterStats,
          erasureJobs: store.listErasureJobs(),
          auditEntries: store.listAuditEntries(),
          auditVerification: store.verifyAuditChain()
        });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/memories/write") {
        const body = await readJson(req);
        const rec = await store.write(
          {
            tenantId: String(body.tenantId ?? "acme_ops"),
            subjectId: String(body.subjectId ?? ""),
            namespace: String(body.namespace ?? "default"),
            purpose: String(body.purpose ?? "support"),
            body: String(body.body ?? ""),
            expiresAt: String(
              body.expiresAt ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            )
          },
          actor
        );
        sendJson(res, 201, { record: rec });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/memories/read") {
        const body = await readJson(req);
        const memories = await store.read(
          {
            tenantId: String(body.tenantId ?? "acme_ops"),
            subjectId: String(body.subjectId ?? ""),
            purpose: String(body.purpose ?? ""),
            namespace: body.namespace ? String(body.namespace) : undefined
          },
          actor
        );
        sendJson(res, 200, { memories });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/memories/search") {
        const body = await readJson(req);
        const memories = await store.search(
          {
            tenantId: String(body.tenantId ?? "acme_ops"),
            subjectId: String(body.subjectId ?? ""),
            purpose: String(body.purpose ?? ""),
            query: String(body.query ?? ""),
            namespace: body.namespace ? String(body.namespace) : undefined
          },
          actor
        );
        sendJson(res, 200, { memories });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/consents/grant") {
        const body = await readJson(req);
        const consent = store.grantConsent(
          String(body.tenantId ?? "acme_ops"),
          String(body.subjectId ?? ""),
          String(body.purpose ?? ""),
          actor
        );
        sendJson(res, 200, { consent });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/consents/revoke") {
        const body = await readJson(req);
        const consent = store.revokeConsent(
          String(body.tenantId ?? "acme_ops"),
          String(body.subjectId ?? ""),
          String(body.purpose ?? ""),
          actor
        );
        sendJson(res, 200, { consent });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/retention/sweep") {
        const result = await store.sweepExpiredMemories(actor);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/erasure") {
        const body = await readJson(req);
        const job = await store.erase(
          String(body.tenantId ?? "acme_ops"),
          String(body.subjectId ?? ""),
          actor
        );
        sendJson(res, 200, { job });
        return;
      }

      if (req.method === "POST" && url.pathname === "/api/receipts/verify") {
        const body = await readJson(req);
        const receipt = body.receipt as SignedErasureReceipt;
        const publicKeyPem = typeof body.publicKeyPem === "string" ? body.publicKeyPem : receipt.publicKeyPem;
        const valid = verifyErasureReceipt(receipt, publicKeyPem);
        sendJson(res, 200, { valid });
        return;
      }

      if (req.method === "GET" && url.pathname === "/api/audit/verify") {
        sendJson(res, 200, store.verifyAuditChain());
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof ConsentRefusedError) {
        sendJson(res, 403, { error: err.message, code: "CONSENT_REFUSED" });
        return;
      }
      if (err instanceof AuthorizationError) {
        sendJson(res, 403, { error: err.message, code: "ADMIN_ROLE_REQUIRED" });
        return;
      }
      if (err instanceof ErasureVerificationError) {
        sendJson(res, 409, { error: err.message, code: "ERASURE_VERIFICATION_FAILED", job: err.job });
        return;
      }
      sendJson(res, 400, { error: err instanceof Error ? err.message : "Bad request" });
    }
  });
}

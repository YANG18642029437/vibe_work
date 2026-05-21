import type { FastifyInstance } from "fastify";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { assertLocalIntranetRequestAllowed } from "../local-intranet/local-intranet-policy";
import { LocalIntranetStore } from "../local-intranet/local-intranet-store";
import type { LocalIntranetAllowlistEntry } from "../local-intranet/local-intranet-types";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const paramsSchema = z.object({ sessionId: z.string().min(1) });
const allowlistEntrySchema = z.object({
  id: z.string().min(1),
  protocol: z.enum(["http", "https"]),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  pathPrefix: z.string().min(1),
  methods: z.array(z.string().min(1)).min(1),
  description: z.string().optional()
});
const allowlistSchema = z.object({
  allowlist: z.array(allowlistEntrySchema)
});
const testSchema = z.object({
  method: z.string().min(1),
  url: z.string().min(1)
});

const leases = new Map<string, { pairingCode: string; leaseToken: string; expiresAt: string }>();

export async function registerLocalIntranetRoutes(app: FastifyInstance, options: { supervisor: SessionSupervisor }) {
  app.get("/v1/sessions/:sessionId/local-intranet", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), leases.get(params.sessionId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet state failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/local-intranet/allowlist", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = allowlistSchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      const config = await store.saveConfig({ schemaVersion: 1, enabled: true, allowlist: body.allowlist });
      return stateResponse(params.sessionId, config, await store.listRequestLogs(), leases.get(params.sessionId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet allowlist update failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/local-intranet/leases", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const lease = {
        pairingCode: String(Math.floor(100000 + Math.random() * 900000)),
        leaseToken: randomBytes(24).toString("base64url"),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
      };
      leases.set(params.sessionId, lease);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), lease);
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet lease create failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.delete("/v1/sessions/:sessionId/local-intranet/leases/current", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      leases.delete(params.sessionId);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return stateResponse(params.sessionId, await store.readConfig(), await store.listRequestLogs(), undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet lease revoke failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/local-intranet/requests", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return { sessionId: params.sessionId, requests: await store.listRequestLogs() };
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet request log failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/local-intranet/test", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = testSchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      const config = await store.readConfig();
      const policy = assertLocalIntranetRequestAllowed({ allowlist: config.allowlist, method: body.method, url: body.url });
      if (!policy.allowed) {
        return reply.code(403).send({ error: { code: policy.reason, message: policy.reason } });
      }
      await store.appendRequestLog({
        requestId: `req_${randomUUID()}`,
        time: new Date().toISOString(),
        method: body.method.toUpperCase(),
        url: body.url,
        source: "web-test",
        errorType: "CONNECTOR_NOT_CONNECTED"
      });
      return reply.code(409).send({ error: { code: "CONNECTOR_NOT_CONNECTED", message: "local connector is not connected" } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "local intranet test failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });
}

function stateResponse(
  sessionId: string,
  config: { enabled: boolean; allowlist: LocalIntranetAllowlistEntry[] },
  requests: unknown[],
  lease?: { pairingCode: string; expiresAt: string }
) {
  return {
    sessionId,
    status: lease ? "waiting" : config.enabled ? "waiting" : "disabled",
    pairingCode: lease?.pairingCode ?? null,
    connectorName: null,
    leaseExpiresAt: lease?.expiresAt ?? null,
    allowlist: config.allowlist,
    requests
  };
}

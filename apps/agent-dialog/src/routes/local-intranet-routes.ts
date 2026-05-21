import type { FastifyInstance } from "fastify";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { LocalIntranetConnectorManager } from "../local-intranet/local-intranet-connector-manager";
import { readLocalIntranetGuide } from "../local-intranet/local-intranet-guide";
import { assertLocalIntranetRequestAllowed } from "../local-intranet/local-intranet-policy";
import { LocalIntranetStore } from "../local-intranet/local-intranet-store";
import type { LocalIntranetAllowlistEntry, LocalIntranetCliDownloads } from "../local-intranet/local-intranet-types";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import type { ControlPlaneLocalIntranetClient } from "../skills/control-plane-skill-client";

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
const relayRequestSchema = testSchema.extend({
  headers: z.record(z.string(), z.string()).optional(),
  bodyBase64: z.string().optional(),
  timeoutMs: z.number().int().min(100).max(30_000).optional()
});

const leases = new Map<string, { pairingCode: string; leaseToken: string; expiresAt: string }>();

export async function registerLocalIntranetRoutes(
  app: FastifyInstance,
  options: { supervisor: SessionSupervisor; connectorManager: LocalIntranetConnectorManager; controlPlane?: ControlPlaneLocalIntranetClient }
) {
  app.get("/v1/sessions/:sessionId/local-intranet", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      return await stateResponse({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        config: await store.readConfig(),
        requests: await store.listRequestLogs(),
        lease: leases.get(params.sessionId),
        connectorConnected: options.connectorManager.connected(params.sessionId),
        cliDownloads: await readCliDownloads(options.controlPlane)
      });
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
      return await stateResponse({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        config,
        requests: await store.listRequestLogs(),
        lease: leases.get(params.sessionId),
        connectorConnected: options.connectorManager.connected(params.sessionId),
        cliDownloads: await readCliDownloads(options.controlPlane)
      });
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
      return await stateResponse({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        config: await store.readConfig(),
        requests: await store.listRequestLogs(),
        lease,
        connectorConnected: options.connectorManager.connected(params.sessionId),
        cliDownloads: await readCliDownloads(options.controlPlane)
      });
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
      return await stateResponse({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        config: await store.readConfig(),
        requests: await store.listRequestLogs(),
        lease: undefined,
        connectorConnected: false,
        cliDownloads: await readCliDownloads(options.controlPlane)
      });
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

  app.get("/v1/sessions/:sessionId/local-intranet/connect", { websocket: true }, (socket, request) => {
    const params = paramsSchema.parse(request.params);
    const lease = leases.get(params.sessionId);
    const token = typeof request.query === "object" && request.query && "leaseToken" in request.query
      ? String((request.query as { leaseToken?: unknown }).leaseToken ?? "")
      : "";
    if (!lease || token !== lease.leaseToken) {
      socket.close(1008, "invalid lease token");
      return;
    }
    options.connectorManager.attach(params.sessionId, socket);
    socket.send(JSON.stringify({ type: "connected", sessionId: params.sessionId }));
  });

  app.post("/v1/sessions/:sessionId/local-intranet/requests", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = relayRequestSchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new LocalIntranetStore(process.view.stateRoot);
      const config = await store.readConfig();
      const policy = assertLocalIntranetRequestAllowed({ allowlist: config.allowlist, method: body.method, url: body.url });
      if (!policy.allowed) {
        return reply.code(403).send({ error: { code: policy.reason, message: policy.reason } });
      }
      const response = await options.connectorManager.relay(params.sessionId, body);
      await store.appendRequestLog({
        requestId: response.requestId,
        time: new Date().toISOString(),
        method: body.method.toUpperCase(),
        url: body.url,
        status: response.status,
        durationMs: response.durationMs,
        source: "ai"
      });
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : "LOCAL_INTRANET_RELAY_FAILED";
      const status = message === "SESSION_NOT_FOUND" ? 404 : message === "CONNECTOR_NOT_CONNECTED" ? 409 : 504;
      return reply.code(status).send({ error: { code: message, message } });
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

async function stateResponse(input: {
  sessionId: string;
  workspacePath: string;
  config: { enabled: boolean; allowlist: LocalIntranetAllowlistEntry[] };
  requests: unknown[];
  lease?: { pairingCode: string; leaseToken: string; expiresAt: string };
  connectorConnected: boolean;
  cliDownloads?: LocalIntranetCliDownloads;
}) {
  return {
    sessionId: input.sessionId,
    status: input.connectorConnected ? "connected" : input.lease ? "waiting" : input.config.enabled ? "waiting" : "disabled",
    pairingCode: input.lease?.pairingCode ?? null,
    webSocketPath: input.lease ? localIntranetWebSocketPath(input.sessionId, input.lease.leaseToken) : null,
    connectorName: input.connectorConnected ? "vibe-work CLI" : null,
    leaseExpiresAt: input.lease?.expiresAt ?? null,
    allowlist: input.config.allowlist,
    requests: input.requests,
    guide: await readLocalIntranetGuide(input.workspacePath),
    ...(input.cliDownloads ? { cliDownloads: input.cliDownloads } : {})
  };
}

function localIntranetWebSocketPath(sessionId: string, leaseToken: string) {
  const encodedSessionId = encodeURIComponent(sessionId);
  const encodedToken = encodeURIComponent(leaseToken);
  return `/v1/sessions/${encodedSessionId}/local-intranet/connect?leaseToken=${encodedToken}`;
}

async function readCliDownloads(controlPlane?: ControlPlaneLocalIntranetClient): Promise<LocalIntranetCliDownloads | undefined> {
  if (!controlPlane?.isConfigured()) {
    return undefined;
  }
  try {
    const config = await controlPlane.getLocalIntranetConfig();
    if (!config.cliDownloads || config.cliDownloads.downloads.length === 0) {
      return undefined;
    }
    return config.cliDownloads;
  } catch {
    return undefined;
  }
}

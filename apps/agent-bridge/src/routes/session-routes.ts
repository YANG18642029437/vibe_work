import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { AgentBridgeConfig, BridgeProviderName, BridgeRunnerMode } from "../config.js";
import { prepareSse, writeSse } from "../events/sse.js";
import type { SessionSupervisor } from "../sessions/session-supervisor.js";

interface RouteDeps {
  config: AgentBridgeConfig;
  supervisor: SessionSupervisor;
}

interface SessionParams {
  bridgeSessionId: string;
}

function assertAuthorized(request: FastifyRequest, config: AgentBridgeConfig): void {
  if (!config.bridgeToken) return;
  const headerToken = request.headers["x-agent-bridge-token"];
  const bearer = request.headers.authorization?.startsWith("Bearer ")
    ? request.headers.authorization.slice("Bearer ".length)
    : undefined;
  const token = Array.isArray(headerToken) ? headerToken[0] : headerToken;
  if (token !== config.bridgeToken && bearer !== config.bridgeToken) {
    throw new Error("unauthorized agent bridge request");
  }
}

function readAfterSeq(request: FastifyRequest): number {
  const query = request.query as { afterSeq?: string };
  const header = request.headers["last-event-id"];
  const raw = query.afterSeq ?? (Array.isArray(header) ? header[0] : header);
  const parsed = raw && raw !== "connected" ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function registerSessionRoutes(server: FastifyInstance, deps: RouteDeps): void {
  server.addHook("preHandler", async (request) => {
    assertAuthorized(request, deps.config);
  });

  server.post("/v1/sessions", async (request) => {
    const body = (request.body ?? {}) as {
      provider?: BridgeProviderName;
      runnerMode?: BridgeRunnerMode;
      workspacePath?: string;
      externalSessionId?: string;
    };
    return deps.supervisor.createSession(body);
  });

  server.get<{ Params: SessionParams }>("/v1/sessions/:bridgeSessionId", async (request, reply) => {
    const session = deps.supervisor.getSession(request.params.bridgeSessionId);
    if (!session) {
      return reply.status(404).send({ message: "bridge session not found" });
    }
    return {
      bridgeSessionId: session.id,
      provider: session.providerName,
      runnerMode: session.runnerMode,
      status: session.status,
      workspacePath: session.workspacePath
    };
  });

  server.post<{ Params: SessionParams }>("/v1/sessions/:bridgeSessionId/messages", async (request, reply) => {
    const body = (request.body ?? {}) as { text?: string; messageId?: string };
    if (!body.text || body.text.trim().length === 0) {
      return reply.status(400).send({ message: "text is required" });
    }
    try {
      const result = await deps.supervisor.sendMessage(request.params.bridgeSessionId, {
        text: body.text,
        messageId: body.messageId
      });
      return reply.status(202).send(result);
    } catch (error) {
      return reply.status(404).send({ message: error instanceof Error ? error.message : String(error) });
    }
  });

  server.get<{ Params: SessionParams }>("/v1/sessions/:bridgeSessionId/events/stream", async (request, reply) => {
    const session = deps.supervisor.getSession(request.params.bridgeSessionId);
    if (!session) {
      return reply.status(404).send({ message: "bridge session not found" });
    }

    reply.hijack();
    prepareSse(reply);
    const iterator = session.subscribeEnvelopes(readAfterSeq(request))[Symbol.asyncIterator]();
    const heartbeat = setInterval(() => {
      writeSse(reply, "heartbeat", { event: { type: "heartbeat", timestamp: new Date().toISOString() } }, undefined);
    }, 30_000);

    request.raw.on("close", async () => {
      clearInterval(heartbeat);
      await iterator.return?.();
    });

    try {
      while (!reply.raw.destroyed) {
        const next = await iterator.next();
        if (next.done) break;
        writeSse(reply, next.value.event.type, { seq: next.value.seq, event: next.value.event }, next.value.id);
      }
    } finally {
      clearInterval(heartbeat);
      if (!reply.raw.destroyed) {
        reply.raw.end();
      }
    }
  });

  server.post<{ Params: SessionParams }>("/v1/sessions/:bridgeSessionId/interrupt", async (request, reply) => {
    const session = deps.supervisor.getSession(request.params.bridgeSessionId);
    if (!session) return reply.status(404).send({ message: "bridge session not found" });
    await session.interrupt();
    return { accepted: true };
  });
}

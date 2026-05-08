import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createEvent } from "../events/agent-event";
import { writeSseEvent, writeSseHeaders } from "../events/sse-writer";
import { assertInternalToken } from "../security/auth";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import { subscribeToProcess } from "../sessions/session-subscription";

const createSessionSchema = z.object({
  projectId: z.string().min(1),
  agentSessionId: z.string().min(1),
  provider: z.enum(["codex", "claude", "fake"]),
  runnerMode: z.enum(["codex_app_server", "claude_sdk", "fake"]),
  workspacePath: z.string().min(1),
  stateRoot: z.string().min(1),
  defaults: z.object({
    model: z.string().min(1),
    permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]),
    thinkingEnabled: z.boolean()
  }),
  externalSessionId: z.string().nullable().optional()
});

const messageSchema = z.object({
  messageId: z.string().optional(),
  input: z.object({
    text: z.string().min(1),
    attachments: z.array(z.unknown()).optional()
  }),
  overrides: z.object({
    model: z.string().min(1).optional(),
    permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]).optional(),
    thinkingEnabled: z.boolean().optional()
  }).optional(),
  client: z.object({
    browserClientId: z.string().min(1).optional()
  }).optional()
});

export interface SessionRouteOptions {
  supervisor: SessionSupervisor;
  token?: string;
}

export async function registerSessionRoutes(app: FastifyInstance, options: SessionRouteOptions) {
  app.post("/v1/sessions", async (request, reply) => {
    try {
      assertInternalToken(request, options.token);
      const input = createSessionSchema.parse(request.body);
      return options.supervisor.createSession(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "session create failed";
      const statusCode = message === "UNAUTHORIZED" ? 401 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      return options.supervisor.getSession(params.sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "session not found";
      return reply.code(404).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/messages", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const input = messageSchema.parse(request.body);
      return await process.queueMessage(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "message rejected";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/interrupt", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const result = options.supervisor.interruptSession(params.sessionId);
      return {
        interrupted: result.interrupted,
        runId: result.runId,
        ...(result.reason ? { reason: result.reason } : {})
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "interrupt failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/events/stream", async (request, reply) => {
    try {
      const params = z.object({ sessionId: z.string() }).parse(request.params);
      const query = z.object({ browserClientId: z.string().default("browser_dev") }).parse(request.query);
      const lastEventId = Number(request.headers["last-event-id"]);
      const process = options.supervisor.requireProcess(params.sessionId);
      reply.hijack();
      writeSseHeaders(reply.raw);

      const cleanupSubscription = subscribeToProcess(process, {
        browserClientId: query.browserClientId,
        lastEventId: Number.isFinite(lastEventId) ? lastEventId : undefined,
        write: (event) => writeSseEvent(reply.raw, event),
        close: () => reply.raw.end()
      });

      const heartbeatTimer = setInterval(() => {
        writeSseEvent(
          reply.raw,
          process.replayBuffer.transient(
            createEvent({
              sessionId: process.view.agentDialogSessionId,
              type: "heartbeat",
              payload: {}
            })
          )
        );
      }, 10_000);

      const cleanup = () => {
        clearInterval(heartbeatTimer);
        cleanupSubscription();
      };
      request.raw.on("close", cleanup);
    } catch (error) {
      const message = error instanceof Error ? error.message : "stream failed";
      if (!reply.sent) {
        return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
      }
    }
  });
}

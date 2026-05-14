import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { RuntimeConfigStore } from "../runtime-config/runtime-config-store";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const paramsSchema = z.object({
  sessionId: z.string().min(1)
});

export async function registerRuntimeConfigRoutes(
  app: FastifyInstance,
  options: { supervisor: SessionSupervisor }
) {
  app.get("/v1/sessions/:sessionId/runtime-configs", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RuntimeConfigStore(process.view.stateRoot);
      return { sessionId: params.sessionId, configs: await store.list() };
    } catch (error) {
      const message = error instanceof Error ? error.message : "runtime config list failed";
      const status = message === "SESSION_NOT_FOUND" ? 404 : 400;
      return reply.code(status).send({
        error: {
          code: message,
          message
        }
      });
    }
  });
}

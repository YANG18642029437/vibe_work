import Fastify, { type FastifyInstance } from "fastify";
import type { PiAgentConfig } from "./config.js";
import { registerPlanningRoutes } from "./planning/planning-controller.js";
import { PiAgentError } from "./planning/planning-schema.js";
import { PlanningService } from "./planning/planning-service.js";

export const buildServer = (config: PiAgentConfig): FastifyInstance => {
  const server = Fastify({
    logger: true
  });
  const planningService = new PlanningService(config);

  server.get("/healthz", async () => ({
    status: "ok",
    service: "pi-agent"
  }));

  registerPlanningRoutes(server, planningService);

  server.setErrorHandler((error, _request, reply) => {
    if (error instanceof PiAgentError) {
      reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message
        }
      });
      return;
    }

    const message = error instanceof Error ? error.message : "internal server error";
    reply.status(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message
      }
    });
  });

  return server;
};

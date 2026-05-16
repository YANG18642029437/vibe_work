import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { AgentSkillService } from "../skills/skill-service";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const listQuerySchema = z.object({
  sessionId: z.string().optional()
});

const paramsSchema = z.object({
  sessionId: z.string().min(1),
  skillCode: z.string().min(1)
});

const installBodySchema = z.object({
  version: z.string().optional()
}).optional();

export interface SkillRouteOptions {
  supervisor: SessionSupervisor;
  skillService: AgentSkillService;
}

export async function registerSkillRoutes(app: FastifyInstance, options: SkillRouteOptions) {
  app.get("/v1/skills", async (request, reply) => {
    try {
      const query = listQuerySchema.parse(request.query);
      const process = query.sessionId ? options.supervisor.requireProcess(query.sessionId) : undefined;
      return await options.skillService.listAvailableSkills({
        sessionId: query.sessionId,
        stateRoot: process?.view.stateRoot
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "skill catalog failed";
      const status = message === "SESSION_NOT_FOUND" ? 404 : 502;
      return reply.code(status).send({
        error: {
          code: message === "SESSION_NOT_FOUND" ? "SESSION_NOT_FOUND" : "control_plane_skill_catalog_failed",
          message
        }
      });
    }
  });

  app.post("/v1/sessions/:sessionId/skills/:skillCode/install", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = installBodySchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      return await options.skillService.installSkill({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        stateRoot: process.view.stateRoot,
        skillCode: params.skillCode,
        version: body?.version
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "skill install failed";
      const status = message === "SESSION_NOT_FOUND"
        ? 404
        : message === "CONTROL_PLANE_SKILL_CLIENT_UNCONFIGURED"
          ? 400
          : 502;
      return reply.code(status).send({
        error: {
          code: status === 502 ? "control_plane_skill_install_failed" : message,
          message
        }
      });
    }
  });
}

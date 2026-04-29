import type { FastifyInstance } from "fastify";
import { parsePlanningBuildRequest } from "./planning-schema.js";
import { PlanningService } from "./planning-service.js";

export const registerPlanningRoutes = (server: FastifyInstance, planningService: PlanningService): void => {
  server.post("/v1/planning/build", async (request) => {
    const payload = parsePlanningBuildRequest(request.body);
    return planningService.buildPlanning(payload);
  });
};

import cors from "@fastify/cors";
import Fastify from "fastify";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerSessionRoutes } from "./routes/session-routes";
import { SessionSupervisor } from "./sessions/session-supervisor";

export interface BuildServerOptions {
  token?: string;
  supervisor?: SessionSupervisor;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: true
  });
  const supervisor = options.supervisor ?? new SessionSupervisor();

  await app.register(cors, {
    origin: true
  });
  await registerHealthRoutes(app);
  await registerSessionRoutes(app, {
    supervisor,
    token: options.token
  });

  return app;
}

import type { AgentDialogGatewayConfig } from "./config";
import cors from "@fastify/cors";
import Fastify from "fastify";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerProviderRoutes } from "./routes/provider-routes";
import { registerSessionRoutes } from "./routes/session-routes";
import { SessionSupervisor } from "./sessions/session-supervisor";

export interface BuildServerOptions {
  token?: string;
  supervisor?: SessionSupervisor;
  gateway?: AgentDialogGatewayConfig;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: true
  });
  const supervisor = options.supervisor ?? new SessionSupervisor({
    gateway: options.gateway
  });

  await app.register(cors, {
    origin: true
  });
  await registerHealthRoutes(app);
  await registerProviderRoutes(app, {
    gateway: options.gateway
  });
  await registerSessionRoutes(app, {
    supervisor,
    token: options.token,
    gateway: options.gateway
  });

  return app;
}

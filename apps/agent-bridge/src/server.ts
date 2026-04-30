import Fastify, { type FastifyInstance } from "fastify";
import type { AgentBridgeConfig } from "./config.js";
import { registerSessionRoutes } from "./routes/session-routes.js";
import type { SessionSupervisor } from "./sessions/session-supervisor.js";

export interface ServerDependencies {
  supervisor?: SessionSupervisor;
}

export function registerRoutes(server: FastifyInstance, config: AgentBridgeConfig, deps: ServerDependencies): void {
  if (deps.supervisor) {
    registerSessionRoutes(server, { config, supervisor: deps.supervisor });
  }
}

export function buildServer(config: AgentBridgeConfig, deps: ServerDependencies = {}): FastifyInstance {
  const server = Fastify({ logger: true });

  server.get("/healthz", async () => ({
    ok: true,
    service: "agent-bridge",
    workspacePath: config.workspacePath,
    defaultProvider: config.defaultProvider,
    defaultRunnerMode: config.defaultRunnerMode
  }));

  registerRoutes(server, config, deps);
  return server;
}

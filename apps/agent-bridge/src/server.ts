import Fastify, { type FastifyInstance } from "fastify";
import type { AgentBridgeConfig } from "./config.js";

export interface ServerDependencies {}

export function registerRoutes(_server: FastifyInstance, _deps: ServerDependencies): void {
  // Session routes are registered in the next implementation slice.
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

  registerRoutes(server, deps);
  return server;
}

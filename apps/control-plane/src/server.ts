import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";
import { asAppError } from "./errors.js";
import { SandboxGarbageCollector } from "./gc.js";
import { K8sSandboxManager } from "./k8s.js";
import { ProjectTaskStore } from "./project-task-store.js";
import { registerSandboxRoutes } from "./routes/sandbox-routes.js";
import { registerTaskRoutes } from "./routes/task-routes.js";
import { SandboxStore } from "./sandbox-store.js";
import { TaskConversationStore } from "./task-conversation-store.js";
import type { DeploymentHistory } from "./deployments.js";
import { createResolveSandboxRecord, type ServerContext, type ServerDependencies } from "./server-context.js";

export const buildServer = (config: AppConfig, dependencies: ServerDependencies = {}): FastifyInstance => {
  const server = Fastify({
    logger: true
  });

  const sandboxStore = dependencies.sandboxStore ?? new SandboxStore();
  const projectTaskStore = dependencies.projectTaskStore ?? new ProjectTaskStore();
  const sandboxManager = dependencies.sandboxManager ?? new K8sSandboxManager(config);
  const taskConversationStore = dependencies.taskConversationStore ?? new TaskConversationStore();
  const deploymentHistory: DeploymentHistory = new Map();
  const resolveSandboxRecord = createResolveSandboxRecord(sandboxStore);
  const sandboxGc = new SandboxGarbageCollector({
    intervalMs: config.sandboxGcIntervalMs,
    store: sandboxStore,
    sandboxManager,
    logger: server.log
  });

  const context: ServerContext = {
    config,
    sandboxStore,
    projectTaskStore,
    sandboxManager,
    deploymentHistory,
    taskConversationStore,
    resolveSandboxRecord
  };

  server.get("/healthz", async () => ({
    status: "ok",
    service: "control-plane"
  }));

  registerTaskRoutes(server, context);
  registerSandboxRoutes(server, context);

  server.addHook("onReady", async () => {
    sandboxGc.start();
  });

  server.addHook("onClose", async () => {
    sandboxGc.stop();
  });

  server.setErrorHandler((error, _request, reply) => {
    const appError = asAppError(error);
    reply.status(appError.statusCode).send({
      error: {
        code: appError.code,
        message: appError.message
      }
    });
  });

  return server;
};

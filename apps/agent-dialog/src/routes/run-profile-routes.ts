import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { RunProfileProcessManager } from "../run-profiles/run-profile-process-manager";
import { RunProfileStore } from "../run-profiles/run-profile-store";
import type { RunProfileIndex } from "../run-profiles/run-profile-types";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const sessionParamsSchema = z.object({
  sessionId: z.string().min(1)
});

const profileParamsSchema = z.object({
  sessionId: z.string().min(1),
  profileId: z.string().min(1)
});

const runProfileSchema = z.object({
  profileId: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(["frontend", "backend", "docs", "worker", "database", "custom"]),
  cwd: z.string().min(1),
  description: z.string().optional(),
  primaryPreview: z.boolean().optional(),
  runtimeRequirements: z.record(z.string(), z.unknown()).optional(),
  installCommand: z.string().optional(),
  buildCommand: z.string().optional(),
  startCommand: z.string().min(1),
  stopCommand: z.string().optional(),
  preRestartCommand: z.string().optional(),
  envFilePaths: z.array(z.string()).optional(),
  env: z.array(z.object({
    name: z.string().min(1),
    value: z.string().nullable().optional(),
    secret: z.boolean().optional(),
    source: z.string().optional(),
    required: z.boolean().optional()
  })).optional(),
  ports: z.array(z.object({
    containerPort: z.number().int().min(1).max(65535),
    protocol: z.string().min(1),
    preview: z.boolean().optional(),
    path: z.string().optional()
  })),
  healthCheck: z.object({
    type: z.string().min(1),
    url: z.string().optional(),
    command: z.string().optional(),
    expectedStatus: z.number().int().optional(),
    intervalSeconds: z.number().int().optional(),
    failureThreshold: z.number().int().optional()
  }),
  dependencies: z.array(z.string()).optional(),
  runMode: z.enum(["manual", "long_running"]),
  autoRestart: z.boolean().optional(),
  watchChanges: z.boolean().optional(),
  watchScopes: z.array(z.string()).optional(),
  watchDebounceSeconds: z.number().int().optional(),
  changeRedeployPolicy: z.string().optional(),
  maxRestartAttempts: z.number().int().optional(),
  failureAction: z.string().optional(),
  aiRepairPolicy: z.string().optional(),
  logRetentionLines: z.number().int().optional()
});

const runProfileIndexSchema = z.object({
  schemaVersion: z.literal(1),
  generatedBy: z.string().default("vibe-work-workspace-preview"),
  updatedAt: z.string().default(() => new Date().toISOString()),
  profiles: z.array(runProfileSchema)
});

const saveRunProfileIndexSchema = z.object({
  index: runProfileIndexSchema
});

export interface RegisterRunProfileRouteOptions {
  supervisor: SessionSupervisor;
  processManager?: RunProfileProcessManager;
}

export async function registerRunProfileRoutes(app: FastifyInstance, options: RegisterRunProfileRouteOptions) {
  const processManager = options.processManager ?? new RunProfileProcessManager();

  app.get("/v1/sessions/:sessionId/run-profiles", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RunProfileStore(process.view.stateRoot);
      return {
        sessionId: params.sessionId,
        index: await store.getIndex(),
        runtimeState: await processManager.getRuntimeState(params.sessionId, process.view.stateRoot)
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profiles list failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/run-profiles", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = saveRunProfileIndexSchema.parse(request.body);
      const store = new RunProfileStore(process.view.stateRoot);
      return {
        sessionId: params.sessionId,
        index: await store.saveIndex(body.index as RunProfileIndex),
        runtimeState: await store.getRuntimeState()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profiles save failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      return reply.code(400).send({ error: { code: "INVALID_RUN_PROFILE_INDEX", message } });
    }
  });

  app.post("/v1/sessions/:sessionId/run-profiles/:profileId/start", async (request, reply) => {
    const params = profileParamsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RunProfileStore(process.view.stateRoot);
      const index = await store.getIndex();
      const profile = index.profiles.find((item) => item.profileId === params.profileId);
      if (!profile) {
        return reply.code(404).send({ error: { code: "RUN_PROFILE_NOT_FOUND", message: "RUN_PROFILE_NOT_FOUND" } });
      }
      const state = await processManager.start({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        stateRoot: process.view.stateRoot,
        profile
      });
      return { sessionId: params.sessionId, profileId: params.profileId, state };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profile start failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/run-profiles/:profileId/stop", async (request, reply) => {
    const params = profileParamsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const state = await processManager.stop(params.sessionId, params.profileId, { stateRoot: process.view.stateRoot });
      return { sessionId: params.sessionId, profileId: params.profileId, state };
    } catch (error) {
      const message = error instanceof Error ? error.message : "run profile stop failed";
      const statusCode =
        message === "SESSION_NOT_FOUND" || message === "RUN_PROFILE_NOT_RUNNING"
          ? 404
          : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });
}

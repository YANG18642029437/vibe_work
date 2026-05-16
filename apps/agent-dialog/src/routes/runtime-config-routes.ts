import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ControlPlaneCallbackClient, type ControlPlaneCallbackConfig } from "../control-plane/control-plane-callback-client";
import { RuntimeConfigStore } from "../runtime-config/runtime-config-store";
import type { RuntimeConfigRecord } from "../runtime-config/runtime-config-types";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const paramsSchema = z.object({
  sessionId: z.string().min(1)
});

const runtimeConfigBodySchema = z.object({
  configType: z.string().min(1),
  configData: z.record(z.string(), z.unknown()).and(z.object({ configKey: z.string().min(1) })),
  restorePolicy: z.enum(["sandbox_local", "inject_on_sandbox_create", "disabled"]).default("sandbox_local")
});

const syncBodySchema = z.object({
  configs: z.array(z.object({
    configType: z.string().min(1),
    configKey: z.string().min(1)
  })).optional()
}).optional();

export async function registerRuntimeConfigRoutes(
  app: FastifyInstance,
  options: { supervisor: SessionSupervisor; callback?: ControlPlaneCallbackConfig }
) {
  const callbackClient = new ControlPlaneCallbackClient(options.callback ?? { timeoutMs: 3000 });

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

  app.put("/v1/sessions/:sessionId/runtime-configs", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = runtimeConfigBodySchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RuntimeConfigStore(process.view.stateRoot);
      const record = await store.upsert({
        configType: body.configType,
        configData: body.configData,
        restorePolicy: body.restorePolicy,
        sync: { status: "unsynced" }
      });
      return { sessionId: params.sessionId, config: record };
    } catch (error) {
      const message = error instanceof Error ? error.message : "runtime config update failed";
      const status = message === "SESSION_NOT_FOUND" ? 404 : 400;
      return reply.code(status).send({
        error: {
          code: message,
          message
        }
      });
    }
  });

  app.post("/v1/sessions/:sessionId/runtime-configs/sync", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const body = syncBodySchema.parse(request.body);
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RuntimeConfigStore(process.view.stateRoot);
      const configs = filterConfigs(await store.list(), body?.configs);
      const occurredAt = new Date().toISOString();
      const response = await callbackClient.send({
        schemaVersion: 1,
        source: {
          projectId: process.view.projectId,
          agentDialogInstanceId: params.sessionId
        },
        events: configs.map((config) => ({
          eventId: `evt_${randomUUID()}`,
          eventType: "runtime_config_changed",
          occurredAt,
          payload: {
            configType: config.configType,
            configData: config.configData,
            restorePolicy: config.restorePolicy
          }
        }))
      });
      const accepted = Boolean((response as { accepted?: boolean }).accepted);
      const now = new Date().toISOString();
      await Promise.all(configs.map((config) => store.upsert({
        ...config,
        sync: accepted
          ? { status: "synced", lastSyncedAt: now }
          : {
              status: callbackClient.enabled() ? "failed" : "disabled",
              lastSyncError: syncErrorMessage(response)
            },
        updatedAt: now
      })));
      return {
        sessionId: params.sessionId,
        attemptedCount: configs.length,
        callback: response
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "runtime config sync failed";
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

function filterConfigs(
  configs: RuntimeConfigRecord[],
  selected: Array<{ configType: string; configKey: string }> | undefined
): RuntimeConfigRecord[] {
  if (!selected?.length) {
    return configs;
  }
  const keys = new Set(selected.map((item) => `${item.configType}:${item.configKey}`));
  return configs.filter((item) => keys.has(`${item.configType}:${item.configData.configKey}`));
}

function syncErrorMessage(response: unknown): string {
  if (!response || typeof response !== "object") {
    return "callback failed";
  }
  const record = response as { message?: unknown; status?: unknown; disabled?: unknown };
  if (record.disabled) {
    return "callback disabled";
  }
  if (typeof record.message === "string") {
    return record.message;
  }
  if (record.status !== undefined) {
    return `callback status ${record.status}`;
  }
  return "callback not accepted";
}

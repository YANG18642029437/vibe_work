import type { FastifyInstance } from "fastify";
import { ensure } from "../errors.js";
import { parseOptionalLimit, parseQueryPath } from "../parsers.js";
import type { ServerContext } from "../server-context.js";

interface CreateSandboxRequest {
  image?: string;
  ttlSeconds?: number;
}

interface WriteFileRequest {
  path?: string;
  content?: string;
}

interface ExecRequest {
  command?: string;
  timeoutMs?: number;
}

export const registerSandboxRoutes = (server: FastifyInstance, context: ServerContext): void => {
  const { config, sandboxManager, sandboxStore, resolveSandboxRecord } = context;

  server.post("/sandboxes", async (request) => {
    const payload = (request.body ?? {}) as CreateSandboxRequest;
    if (payload.image !== undefined) {
      ensure(typeof payload.image === "string" && payload.image.length > 0, "INVALID_REQUEST", "image must be a non-empty string", 400);
    }
    if (payload.ttlSeconds !== undefined) {
      ensure(Number.isInteger(payload.ttlSeconds) && payload.ttlSeconds > 0, "INVALID_REQUEST", "ttlSeconds must be a positive integer", 400);
    }

    const record = await sandboxManager.createSandbox(payload.image, payload.ttlSeconds);
    sandboxStore.save(record);
    const status = await sandboxManager.readSandboxStatus(record);
    return {
      sandbox: status
    };
  });

  server.get("/sandboxes/:id", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const record = resolveSandboxRecord(sandboxId);
    const status = await sandboxManager.readSandboxStatus(record);
    return {
      sandbox: status
    };
  });

  server.delete("/sandboxes/:id", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const record = resolveSandboxRecord(sandboxId);
    await sandboxManager.deleteSandbox(record);
    sandboxStore.remove(sandboxId);
    return {
      sandboxId,
      deleted: true
    };
  });

  server.post("/sandboxes/:id/files/write", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as WriteFileRequest;
    ensure(typeof payload.path === "string" && payload.path.length > 0, "INVALID_REQUEST", "path is required", 400);
    ensure(typeof payload.content === "string", "INVALID_REQUEST", "content must be a string", 400);

    const record = resolveSandboxRecord(sandboxId);
    return sandboxManager.callRuntime(record, "/files/write", {
      method: "POST",
      body: {
        path: payload.path,
        content: payload.content
      }
    });
  });

  server.get("/sandboxes/:id/files/read", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const path = parseQueryPath(request.query);
    const encodedPath = encodeURIComponent(path);
    const record = resolveSandboxRecord(sandboxId);
    return sandboxManager.callRuntime(record, `/files/read?path=${encodedPath}`, { method: "GET" });
  });

  server.get("/sandboxes/:id/files/list", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const path = parseQueryPath(request.query);
    const encodedPath = encodeURIComponent(path);
    const record = resolveSandboxRecord(sandboxId);
    return sandboxManager.callRuntime(record, `/files/list?path=${encodedPath}`, { method: "GET" });
  });

  server.post("/sandboxes/:id/exec", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as ExecRequest;
    ensure(typeof payload.command === "string" && payload.command.length > 0, "INVALID_REQUEST", "command is required", 400);
    if (payload.timeoutMs !== undefined) {
      ensure(Number.isInteger(payload.timeoutMs) && payload.timeoutMs > 0, "INVALID_REQUEST", "timeoutMs must be a positive integer", 400);
    }

    const record = resolveSandboxRecord(sandboxId);
    return sandboxManager.callRuntime(record, "/exec", {
      method: "POST",
      timeoutMs: payload.timeoutMs ?? config.defaultExecTimeoutMs,
      body: {
        command: payload.command,
        timeoutMs: payload.timeoutMs ?? config.defaultExecTimeoutMs
      }
    });
  });

  server.get("/sandboxes/:id/logs", async (request) => {
    const sandboxId = (request.params as { id: string }).id;
    const limit = parseOptionalLimit(request.query);
    const clampedLimit = Math.min(limit ?? 50, config.maxLogsLimit);
    const record = resolveSandboxRecord(sandboxId);
    return sandboxManager.callRuntime(record, `/logs?limit=${clampedLimit}`, { method: "GET" });
  });
};

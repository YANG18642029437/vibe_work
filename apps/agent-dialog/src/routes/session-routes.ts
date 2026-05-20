import type { AgentDialogGatewayConfig } from "../config";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { createEvent } from "../events/agent-event";
import { writeSseEvent, writeSseHeaders } from "../events/sse-writer";
import { assertInternalToken } from "../security/auth";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import { subscribeToProcess } from "../sessions/session-subscription";
import type { TerminalClientFrame, TerminalServerFrame } from "../terminal/terminal-types";
import { TerminalManager } from "../terminal/terminal-manager";
import { uploadedFileSchema } from "../uploads/uploaded-file";
import { previewWorkspaceFile } from "../workspace/workspace-file-preview";
import {
  ensureWorkspaceGitRepository,
  getWorkspaceGitCommitDiff,
  getWorkspaceGitDiff,
  getWorkspaceGitLog
} from "../workspace/workspace-git";
import { getWorkspaceGitStatus } from "../workspace/workspace-git-status";
import { listWorkspaceFiles, readWorkspaceFile } from "../workspace/workspace-files";
import {
  createWorkspaceDirectory,
  createWorkspaceFile,
  deleteWorkspaceEntry,
  moveWorkspaceEntry,
  saveWorkspaceUpload,
  writeWorkspaceTextFile
} from "../workspace/workspace-file-mutations";
import { readWorkspaceRawFile } from "../workspace/workspace-raw-files";

const createSessionSchema = z.object({
  projectId: z.string().min(1),
  agentSessionId: z.string().min(1),
  provider: z.enum(["codex", "claude", "fake"]),
  runnerMode: z.enum(["codex_app_server", "claude_sdk", "fake"]),
  workspacePath: z.string().min(1),
  stateRoot: z.string().min(1),
  defaults: z.object({
    model: z.string().min(1),
    permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]),
    thinkingEnabled: z.boolean()
  }),
  requestedSessionId: z.string().min(1).optional(),
  restorePolicy: z.enum(["create", "restore_or_create"]).default("create"),
  externalSessionId: z.string().nullable().optional()
});

const messageSchema = z.object({
  messageId: z.string().optional(),
  input: z.object({
    text: z.string().min(1),
    attachments: z.array(uploadedFileSchema).optional()
  }),
  overrides: z.object({
    model: z.string().min(1).optional(),
    permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"]).optional(),
    thinkingEnabled: z.boolean().optional()
  }).optional(),
  client: z.object({
    browserClientId: z.string().min(1).optional()
  }).optional()
});

const workspaceFileVisibilityQuerySchema = z.object({
  showHidden: z.enum(["true", "false"]).optional(),
  includeHidden: z.enum(["true", "false"]).optional()
});

const workspaceFileListQuerySchema = workspaceFileVisibilityQuerySchema.extend({
  path: z.string().optional(),
  maxDepth: z.coerce.number().int().min(1).max(4).optional(),
  maxEntries: z.coerce.number().int().min(1).max(2000).optional()
});

function toIncludeHidden(query: z.infer<typeof workspaceFileVisibilityQuerySchema>): boolean {
  return query.showHidden === "true" || query.includeHidden === "true";
}

const workspaceTextFileWriteSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  encoding: z.literal("utf-8").optional()
});

const workspaceFileCreateSchema = workspaceTextFileWriteSchema.extend({
  overwrite: z.boolean().optional()
});

const workspaceDirectoryCreateSchema = z.object({
  path: z.string().min(1)
});

const workspaceFileMoveSchema = z.object({
  fromPath: z.string().min(1),
  toPath: z.string().min(1),
  overwrite: z.boolean().optional()
});

const workspaceFileDeleteSchema = z.object({
  path: z.string().min(1),
  recursive: z.boolean().optional()
});

const workspaceFileUploadQuerySchema = workspaceFileVisibilityQuerySchema.extend({
  directory: z.string().optional(),
  overwrite: z.enum(["true", "false"]).optional()
});

const modeSchema = z.object({
  permissionMode: z.enum(["default", "acceptEdits", "plan", "bypassPermissions"])
});

const modelSchema = z.object({
  model: z.string().min(1)
});

const sessionMetadataListQuerySchema = z.object({
  projectId: z.string().min(1).optional(),
  includeArchived: z.preprocess((value) => value === true || value === "true", z.boolean()).default(false),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const sessionMetadataPatchSchema = z.object({
  title: z.string().optional(),
  starred: z.boolean().optional(),
  archived: z.boolean().optional()
});

const sessionParamsSchema = z.object({
  sessionId: z.string().min(1)
});

const queueRunParamsSchema = z.object({
  sessionId: z.string().min(1),
  runId: z.string().min(1)
});

const createTerminalSchema = z.object({
  cwd: z.string().optional(),
  cols: z.coerce.number().int().min(20).max(300).optional(),
  rows: z.coerce.number().int().min(8).max(120).optional(),
  shell: z.literal("default").optional()
});

const terminalParamsSchema = z.object({
  sessionId: z.string().min(1),
  terminalId: z.string().min(1)
});

export interface SessionRouteOptions {
  supervisor: SessionSupervisor;
  terminalManager?: TerminalManager;
  token?: string;
  gateway?: AgentDialogGatewayConfig;
}

export async function registerSessionRoutes(app: FastifyInstance, options: SessionRouteOptions) {
  const terminalManager = options.terminalManager ?? new TerminalManager();

  app.post("/v1/sessions", async (request, reply) => {
    try {
      assertInternalToken(request, options.token);
      const input = createSessionSchema.parse(request.body);
      return toSessionResponse(options.supervisor.ensureSession(input));
    } catch (error) {
      const message = error instanceof Error ? error.message : "session create failed";
      const statusCode = message === "UNAUTHORIZED" ? 401 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions", async (request, reply) => {
    try {
      assertInternalToken(request, options.token);
      const query = sessionMetadataListQuerySchema.parse(request.query);
      return options.supervisor.listSessionMetadata(query);
    } catch (error) {
      const message = error instanceof Error ? error.message : "session metadata list failed";
      const statusCode = message === "UNAUTHORIZED" ? 401 : 400;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      return toSessionResponse(options.supervisor.getSession(params.sessionId));
    } catch (error) {
      const message = error instanceof Error ? error.message : "session not found";
      return reply.code(404).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/metadata", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      assertInternalToken(request, options.token);
      return options.supervisor.getSessionMetadata(params.sessionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "session metadata not found";
      return reply.code(message === "UNAUTHORIZED" ? 401 : 404).send({ error: { code: message, message } });
    }
  });

  app.patch("/v1/sessions/:sessionId/metadata", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      assertInternalToken(request, options.token);
      const body = sessionMetadataPatchSchema.parse(request.body);
      return options.supervisor.updateSessionMetadata(params.sessionId, body);
    } catch (error) {
      const message = error instanceof Error ? error.message : "session metadata update failed";
      if (message === "UNAUTHORIZED") {
        return reply.code(401).send({ error: { code: message, message } });
      }
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      return reply.code(400).send({
        error: { code: message === "INVALID_SESSION_METADATA" ? message : "INVALID_SESSION_METADATA", message }
      });
    }
  });

  app.put("/v1/sessions/:sessionId/mode", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const body = modeSchema.parse(request.body);
      return options.supervisor.requireProcess(params.sessionId).setPermissionMode(body.permissionMode);
    } catch (error) {
      const message = error instanceof Error ? error.message : "set mode failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/model", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const body = modelSchema.parse(request.body);
      return options.supervisor.requireProcess(params.sessionId).setModel(body.model);
    } catch (error) {
      const message = error instanceof Error ? error.message : "set model failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/queue", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      return {
        sessionId: params.sessionId,
        ...options.supervisor.getQueueStatus(params.sessionId)
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "queue status failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.delete("/v1/sessions/:sessionId/queue/:runId", async (request, reply) => {
    const params = queueRunParamsSchema.parse(request.params);
    try {
      const result = options.supervisor.cancelQueuedRun(params.sessionId, params.runId);
      if (!result.cancelled && result.reason === "RUN_NOT_FOUND") {
        return reply.code(404).send({
          error: {
            code: "RUN_NOT_FOUND",
            message: "run not found"
          }
        });
      }
      if (!result.cancelled && result.reason === "ACTIVE_RUN_REQUIRES_INTERRUPT") {
        return reply.code(409).send({
          error: {
            code: "ACTIVE_RUN_REQUIRES_INTERRUPT",
            message: "active run requires interrupt"
          }
        });
      }
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "queue cancel failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/messages", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const input = messageSchema.parse(request.body);
      return await process.queueMessage(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "message rejected";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = workspaceFileListQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return {
        sessionId: params.sessionId,
        ...listWorkspaceFiles({
          workspacePath: process.view.workspacePath,
          path: query.path,
          maxDepth: query.maxDepth,
          maxEntries: query.maxEntries,
          includeHidden: toIncludeHidden(query)
        })
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "list workspace files failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/files/read", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z
      .object({ path: z.string().min(1) })
      .merge(workspaceFileVisibilityQuerySchema)
      .parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return readWorkspaceFile({
        workspacePath: process.view.workspacePath,
        path: query.path,
        includeHidden: toIncludeHidden(query)
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "read workspace file failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return reply.code(404).send({
          error: {
            code: "FILE_NOT_FOUND",
            message: "FILE_NOT_FOUND"
          }
        });
      }
      return reply.code(400).send({ error: { code: message, message } });
    }
  });

  app.put("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileVisibilityQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = workspaceTextFileWriteSchema.parse(request.body);
      const result = writeWorkspaceTextFile({
        workspacePath: process.view.workspacePath,
        path: body.path,
        content: body.content,
        includeHidden: toIncludeHidden(query)
      });
      process.recordWorkspaceFileMutation({
        path: result.path,
        changeType: "updated",
        sizeBytes: result.sizeBytes,
        modifiedAt: result.modifiedAt
      });
      return result;
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "write workspace file failed");
    }
  });

  app.post("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileVisibilityQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = workspaceFileCreateSchema.parse(request.body);
      const result = createWorkspaceFile({
        workspacePath: process.view.workspacePath,
        path: body.path,
        content: body.content,
        overwrite: body.overwrite,
        includeHidden: toIncludeHidden(query)
      });
      process.recordWorkspaceFileMutation({
        path: result.path,
        changeType: body.overwrite ? "updated" : "created",
        sizeBytes: result.sizeBytes,
        modifiedAt: result.modifiedAt
      });
      return result;
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "create workspace file failed");
    }
  });

  app.post("/v1/sessions/:sessionId/workspace/directories", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileVisibilityQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = workspaceDirectoryCreateSchema.parse(request.body);
      const result = createWorkspaceDirectory({
        workspacePath: process.view.workspacePath,
        path: body.path,
        includeHidden: toIncludeHidden(query)
      });
      process.recordWorkspaceFileMutation({
        path: result.path,
        changeType: "created",
        sizeBytes: result.sizeBytes,
        modifiedAt: result.modifiedAt
      });
      return result;
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "create workspace directory failed");
    }
  });

  app.patch("/v1/sessions/:sessionId/workspace/files/move", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileVisibilityQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = workspaceFileMoveSchema.parse(request.body);
      const result = moveWorkspaceEntry({
        workspacePath: process.view.workspacePath,
        fromPath: body.fromPath,
        toPath: body.toPath,
        overwrite: body.overwrite,
        includeHidden: toIncludeHidden(query)
      });
      process.recordWorkspaceFileMutation({
        path: body.fromPath,
        changeType: "deleted"
      });
      process.recordWorkspaceFileMutation({
        path: result.path,
        changeType: "created",
        sizeBytes: result.sizeBytes,
        modifiedAt: result.modifiedAt
      });
      return result;
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "move workspace entry failed");
    }
  });

  app.delete("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileVisibilityQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const body = workspaceFileDeleteSchema.parse(request.body);
      const result = deleteWorkspaceEntry({
        workspacePath: process.view.workspacePath,
        path: body.path,
        recursive: body.recursive,
        includeHidden: toIncludeHidden(query)
      });
      process.recordWorkspaceFileMutation({
        path: result.path,
        changeType: "deleted"
      });
      return result;
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "delete workspace entry failed");
    }
  });

  app.post("/v1/sessions/:sessionId/workspace/files/upload", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    const query = workspaceFileUploadQuerySchema.parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const files = [];
      for await (const part of request.files()) {
        const chunks: Buffer[] = [];
        for await (const chunk of part.file) {
          chunks.push(chunk);
        }
        const result = saveWorkspaceUpload({
          workspacePath: process.view.workspacePath,
          directory: query.directory,
          fileName: part.filename,
          bytes: Buffer.concat(chunks),
          overwrite: query.overwrite === "true",
          includeHidden: toIncludeHidden(query)
        });
        process.recordWorkspaceFileMutation({
          path: result.path,
          changeType: query.overwrite === "true" ? "updated" : "created",
          sizeBytes: result.sizeBytes,
          modifiedAt: result.modifiedAt
        });
        files.push(result);
      }
      if (files.length === 0) {
        throw new Error("NO_FILES_UPLOADED");
      }
      return { files };
    } catch (error) {
      return sendWorkspaceMutationError(reply, error, "upload workspace files failed");
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/files/preview", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z
      .object({ path: z.string().min(1) })
      .merge(workspaceFileVisibilityQuerySchema)
      .parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const includeHidden = toIncludeHidden(query);
      const rawUrl = `/v1/sessions/${params.sessionId}/workspace/files/raw?path=${encodeURIComponent(query.path)}${includeHidden ? "&showHidden=true" : ""}`;
      return await previewWorkspaceFile({
        workspacePath: process.view.workspacePath,
        path: query.path,
        rawUrl,
        includeHidden
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "preview workspace file failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return reply.code(404).send({ error: { code: "FILE_NOT_FOUND", message: "FILE_NOT_FOUND" } });
      }
      return reply.code(400).send({ error: { code: "WORKSPACE_FILE_PREVIEW_FAILED", message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/files/raw", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z
      .object({ path: z.string().min(1) })
      .merge(workspaceFileVisibilityQuerySchema)
      .parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const raw = readWorkspaceRawFile({
        workspacePath: process.view.workspacePath,
        path: query.path,
        includeHidden: toIncludeHidden(query)
      });
      return reply
        .header("content-type", raw.contentType)
        .header("content-disposition", `inline; filename="${encodeURIComponent(raw.path.split("/").at(-1) ?? "file")}"`)
        .send(raw.bytes);
    } catch (error) {
      const message = error instanceof Error ? error.message : "read workspace raw file failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return reply.code(404).send({ error: { code: "FILE_NOT_FOUND", message: "FILE_NOT_FOUND" } });
      }
      if (message === "UNSUPPORTED_RAW_FILE" || message === "PREVIEW_TOO_LARGE") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      return reply.code(400).send({ error: { code: "WORKSPACE_RAW_FILE_FAILED", message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/git/status", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const status = await getWorkspaceGitStatus({ workspacePath: process.view.workspacePath });
      const observedChanges = process.recordWorkspaceGitStatus(status.files);
      return {
        sessionId: params.sessionId,
        ...status,
        observedChanges
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace git status failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
        error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_GIT_STATUS_FAILED", message }
      });
    }
  });

  app.post("/v1/sessions/:sessionId/workspace/git/ensure", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const status = await ensureWorkspaceGitRepository({ workspacePath: process.view.workspacePath });
      const observedChanges = process.recordWorkspaceGitStatus(status.files);
      return {
        sessionId: params.sessionId,
        ...status,
        observedChanges
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace git ensure failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
        error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_GIT_ENSURE_FAILED", message }
      });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/git/diff", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({ path: z.string().min(1) }).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return await getWorkspaceGitDiff({ workspacePath: process.view.workspacePath, path: query.path });
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace git diff failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_FILE_PATH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      return reply.code(500).send({ error: { code: "WORKSPACE_GIT_DIFF_FAILED", message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/git/log", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) }).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return await getWorkspaceGitLog({ workspacePath: process.view.workspacePath, limit: query.limit });
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace git log failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
        error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_GIT_LOG_FAILED", message }
      });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/git/commit", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({ hash: z.string().min(4).max(40) }).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return await getWorkspaceGitCommitDiff({ workspacePath: process.view.workspacePath, hash: query.hash });
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace git commit diff failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "INVALID_GIT_COMMIT_HASH") {
        return reply.code(400).send({ error: { code: message, message } });
      }
      return reply.code(500).send({ error: { code: "WORKSPACE_GIT_COMMIT_DIFF_FAILED", message } });
    }
  });

  app.get("/v1/sessions/:sessionId/workspace/changes", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return {
        sessionId: params.sessionId,
        ...process.listWorkspaceChanges()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "workspace observation failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 500).send({
        error: { code: message === "SESSION_NOT_FOUND" ? message : "WORKSPACE_OBSERVATION_FAILED", message }
      });
    }
  });

  app.post("/v1/sessions/:sessionId/terminals", async (request, reply) => {
    const params = sessionParamsSchema.parse(request.params);
    try {
      const body = createTerminalSchema.parse(request.body ?? {});
      const process = options.supervisor.requireProcess(params.sessionId);
      const terminal = await terminalManager.createTerminal({
        sessionId: params.sessionId,
        workspacePath: process.view.workspacePath,
        cwd: body.cwd,
        cols: body.cols,
        rows: body.rows
      });
      const snapshot = terminal.snapshot();
      return {
        terminalId: snapshot.terminalId,
        cwd: snapshot.cwd,
        status: snapshot.status,
        webSocketUrl: `/v1/sessions/${params.sessionId}/terminals/${snapshot.terminalId}/ws`
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "terminal create failed";
      const statusCode =
        message === "SESSION_NOT_FOUND" || message === "TERMINAL_NOT_FOUND"
          ? 404
          : message === "INVALID_TERMINAL_CWD"
            ? 400
            : 500;
      return reply.code(statusCode).send({ error: { code: message, message } });
    }
  });

  app.delete("/v1/sessions/:sessionId/terminals/:terminalId", async (request, reply) => {
    const params = terminalParamsSchema.parse(request.params);
    try {
      terminalManager.deleteTerminal(params.sessionId, params.terminalId);
      return { deleted: true, terminalId: params.terminalId };
    } catch (error) {
      const message = error instanceof Error ? error.message : "terminal delete failed";
      return reply.code(message === "TERMINAL_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/terminals/:terminalId/ws", { websocket: true }, (socket, request) => {
    const sendFrame = (frame: TerminalServerFrame) => {
      if (socket.readyState === 1) {
        socket.send(JSON.stringify(frame));
      }
    };

    try {
      const params = terminalParamsSchema.parse(request.params);
      const terminal = terminalManager.getTerminal(params.sessionId, params.terminalId);
      const snapshot = terminal.snapshot();
      const onFrame = (frame: TerminalServerFrame) => sendFrame(frame);

      sendFrame(terminal.readyFrame());
      if (snapshot.buffer) {
        sendFrame({ type: "data", data: snapshot.buffer });
      }

      terminal.on("frame", onFrame);
      socket.on("message", (raw: Buffer) => {
        try {
          const frame = JSON.parse(raw.toString()) as TerminalClientFrame;
          if (frame.type === "input") {
            terminal.write(frame.data);
          } else if (frame.type === "resize") {
            terminal.resize(frame.cols, frame.rows);
          } else if (frame.type === "clear") {
            terminal.clearBuffer();
          } else if (frame.type === "close") {
            terminal.close();
          }
        } catch (error) {
          sendFrame({ type: "error", message: error instanceof Error ? error.message : "invalid terminal frame" });
        }
      });
      socket.on("close", () => {
        terminal.off("frame", onFrame);
      });
    } catch (error) {
      sendFrame({ type: "error", message: error instanceof Error ? error.message : "terminal websocket failed" });
      socket.close();
    }
  });

  app.get("/v1/sessions/:sessionId/transcript", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    const query = z.object({
      direction: z.enum(["backward", "forward"]).optional(),
      beforeSeq: z.coerce.number().optional(),
      afterSeq: z.coerce.number().optional(),
      limit: z.coerce.number().min(1).max(200).default(80)
    }).transform((value) => ({
      ...value,
      direction: value.direction ?? (value.afterSeq !== undefined ? "forward" as const : "backward" as const)
    })).parse(request.query);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      return process.loadTranscript(query);
    } catch (error) {
      const message = error instanceof Error ? error.message : "load transcript failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/approvals/:approvalId", async (request, reply) => {
    const params = z.object({ sessionId: z.string(), approvalId: z.string() }).parse(request.params);
    const body = z.object({
      decision: z.enum(["approved", "denied", "approve_accept_edits"]),
      comment: z.string().optional(),
      client: z.object({ browserClientId: z.string().optional() }).optional()
    }).parse(request.body);
    try {
      return options.supervisor.requireProcess(params.sessionId).resolveApproval(params.approvalId, body);
    } catch (error) {
      const message = error instanceof Error ? error.message : "approval resolve failed";
      if (message === "SESSION_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      if (message === "APPROVAL_NOT_FOUND") {
        return reply.code(404).send({ error: { code: message, message } });
      }
      return reply.code(400).send({ error: { code: message, message } });
    }
  });

  app.post("/v1/sessions/:sessionId/interrupt", async (request, reply) => {
    const params = z.object({ sessionId: z.string() }).parse(request.params);
    try {
      const result = options.supervisor.interruptSession(params.sessionId);
      return {
        interrupted: result.interrupted,
        runId: result.runId,
        ...(result.reason ? { reason: result.reason } : {})
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "interrupt failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });

  app.get("/v1/sessions/:sessionId/events/stream", async (request, reply) => {
    try {
      const params = z.object({ sessionId: z.string() }).parse(request.params);
      const query = z.object({ browserClientId: z.string().default("browser_dev") }).parse(request.query);
      const lastEventId = Number(request.headers["last-event-id"]);
      const process = options.supervisor.requireProcess(params.sessionId);
      reply.hijack();
      writeSseHeaders(reply.raw);

      const cleanupSubscription = subscribeToProcess(process, {
        browserClientId: query.browserClientId,
        lastEventId: Number.isFinite(lastEventId) ? lastEventId : undefined,
        write: (event) => writeSseEvent(reply.raw, event),
        close: () => reply.raw.end()
      });

      const heartbeatTimer = setInterval(() => {
        writeSseEvent(
          reply.raw,
          process.replayBuffer.transient(
            createEvent({
              sessionId: process.view.agentDialogSessionId,
              type: "heartbeat",
              payload: {}
            })
          )
        );
      }, 10_000);

      const cleanup = () => {
        clearInterval(heartbeatTimer);
        cleanupSubscription();
      };
      request.raw.on("close", cleanup);
    } catch (error) {
      const message = error instanceof Error ? error.message : "stream failed";
      if (!reply.sent) {
        return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
      }
    }
  });
}

function sendWorkspaceMutationError(reply: FastifyReply, error: unknown, fallback: string) {
  const errorCode = (error as NodeJS.ErrnoException)?.code;
  const message = error instanceof Error ? error.message : errorCode ?? fallback;
  const code = errorCode === "ENOTEMPTY" ? "DIRECTORY_NOT_EMPTY" : message;
  const statusCode =
    code === "SESSION_NOT_FOUND" || code === "FILE_NOT_FOUND" ? 404 :
    code === "WORKSPACE_FILE_EXISTS" || code === "DIRECTORY_NOT_EMPTY" ? 409 :
    code === "WORKSPACE_FILE_TOO_LARGE" ? 413 :
    code === "WORKSPACE_WEB_MUTATION_FORBIDDEN" ? 403 :
    code === "INVALID_FILE_PATH" ||
      code === "WORKSPACE_ROOT_DELETE_FORBIDDEN" ||
      code === "WORKSPACE_TARGET_IS_DIRECTORY" ||
      code === "PARENT_DIRECTORY_NOT_FOUND" ||
      code === "NO_FILES_UPLOADED"
      ? 400
      : 400;
  return reply.code(statusCode).send({ error: { code, message: code } });
}

function toSessionResponse(
  snapshot: {
    defaults: { permissionMode: string };
    modeVersion: number;
    availableModels?: string[];
    availableModelOptions?: Array<{
      id: string;
      label?: string;
      provider?: string;
      runnerMode?: string;
    }>;
    gateway?: {
      enabled: boolean;
      source: string;
      baseUrl?: string;
    };
  }
) {
  return {
    ...snapshot,
    permissionMode: snapshot.defaults.permissionMode,
    modeVersion: snapshot.modeVersion,
    availableModels: Array.isArray(snapshot.availableModels) ? snapshot.availableModels : [],
    availableModelOptions: Array.isArray(snapshot.availableModelOptions) ? snapshot.availableModelOptions : [],
    gateway: snapshot.gateway ?? {
      enabled: false,
      source: "none"
    }
  };
}

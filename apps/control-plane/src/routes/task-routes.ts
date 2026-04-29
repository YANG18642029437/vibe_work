import type { FastifyInstance } from "fastify";
import { buildAiPlanning } from "../ai-planning.js";
import { createDeploymentRecord, maxDeploymentHistoryLimit, parseDeployTarget } from "../deployments.js";
import { AppError, ensure } from "../errors.js";
import {
  parseNonEmptyString,
  parseNullableString,
  parseOptionalLimit,
  parsePositiveInteger,
  parseProjectType,
  parseQueryPath,
  parseQueryPathWithDefault,
  parseTaskStatus,
  parseVerificationStatus
} from "../parsers.js";
import type { ProjectTaskStore } from "../project-task-store.js";
import type { ServerContext } from "../server-context.js";
import { createTaskExecutionService, type RuntimeFileReadResult } from "../task-execution.js";

interface CreateProjectRequest {
  name?: string;
  type?: string;
  prompt?: string;
}

interface CreateTaskRequest {
  title?: string;
  prompt?: string;
}

interface UpdateTaskRequest {
  status?: unknown;
  planPath?: unknown;
  summaryPath?: unknown;
  sandboxId?: unknown;
  verificationStatus?: unknown;
  commitHash?: unknown;
}

interface RunTaskCommandRequest {
  sandboxId?: unknown;
  command?: unknown;
  image?: unknown;
  ttlSeconds?: unknown;
  timeoutMs?: unknown;
}

interface RunTaskWithAiRequest {
  prompt?: unknown;
  sandboxId?: unknown;
  image?: unknown;
  ttlSeconds?: unknown;
  timeoutMs?: unknown;
}

interface DeployTaskRequest {
  target?: unknown;
}

const taskUpdateFields = ["status", "planPath", "summaryPath", "sandboxId", "verificationStatus", "commitHash"] as const;

export const registerTaskRoutes = (server: FastifyInstance, context: ServerContext): void => {
  const { config, deploymentHistory, projectTaskStore, sandboxStore, sandboxManager, taskConversationStore, resolveSandboxRecord } = context;
  const { executeTaskCommand, resolveTaskWithSandbox } = createTaskExecutionService({
    projectTaskStore,
    sandboxStore,
    sandboxManager,
    taskConversationStore,
    resolveSandboxRecord
  });

  server.post("/projects", async (request) => {
    const payload = (request.body ?? {}) as CreateProjectRequest;
    const name = payload.name;
    const prompt = payload.prompt;
    if (typeof name !== "string" || name.length === 0) {
      throw new AppError("INVALID_REQUEST", "name is required", 400);
    }
    if (typeof prompt !== "string" || prompt.length === 0) {
      throw new AppError("INVALID_REQUEST", "prompt is required", 400);
    }

    const project = projectTaskStore.createProject({
      name,
      type: parseProjectType(payload.type),
      prompt
    });

    return { project };
  });

  server.get("/projects", async () => ({
    projects: projectTaskStore.listProjects()
  }));

  server.get("/projects/:id", async (request) => {
    const projectId = (request.params as { id: string }).id;
    const project = projectTaskStore.getProject(projectId);
    if (!project) {
      throw new AppError("PROJECT_NOT_FOUND", `project ${projectId} does not exist`, 404);
    }
    return { project };
  });

  server.post("/projects/:id/tasks", async (request) => {
    const projectId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as CreateTaskRequest;
    const title = payload.title;
    const prompt = payload.prompt;
    if (typeof title !== "string" || title.length === 0) {
      throw new AppError("INVALID_REQUEST", "title is required", 400);
    }
    if (typeof prompt !== "string" || prompt.length === 0) {
      throw new AppError("INVALID_REQUEST", "prompt is required", 400);
    }

    const task = projectTaskStore.createTask(projectId, {
      title,
      prompt
    });

    return { task };
  });

  server.get("/projects/:id/tasks", async (request) => {
    const projectId = (request.params as { id: string }).id;
    return {
      tasks: projectTaskStore.listTasksByProject(projectId)
    };
  });

  server.get("/tasks/:id", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }
    return { task };
  });

  server.patch("/tasks/:id", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as UpdateTaskRequest;
    ensure(
      taskUpdateFields.some((field) => Object.prototype.hasOwnProperty.call(payload, field)),
      "INVALID_REQUEST",
      "at least one task execution metadata field is required",
      400
    );

    const update: Parameters<ProjectTaskStore["updateTask"]>[1] = {};
    if (Object.prototype.hasOwnProperty.call(payload, "status")) {
      update.status = parseTaskStatus(payload.status);
    }
    if (Object.prototype.hasOwnProperty.call(payload, "planPath")) {
      update.planPath = parseNullableString(payload.planPath, "planPath");
    }
    if (Object.prototype.hasOwnProperty.call(payload, "summaryPath")) {
      update.summaryPath = parseNullableString(payload.summaryPath, "summaryPath");
    }
    if (Object.prototype.hasOwnProperty.call(payload, "sandboxId")) {
      update.sandboxId = parseNullableString(payload.sandboxId, "sandboxId");
    }
    if (Object.prototype.hasOwnProperty.call(payload, "verificationStatus")) {
      update.verificationStatus = parseVerificationStatus(payload.verificationStatus);
    }
    if (Object.prototype.hasOwnProperty.call(payload, "commitHash")) {
      update.commitHash = parseNullableString(payload.commitHash, "commitHash");
    }

    return {
      task: projectTaskStore.updateTask(taskId, update)
    };
  });

  server.post("/tasks/:id/run-command", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as RunTaskCommandRequest;
    const command = parseNonEmptyString(payload.command, "command");
    const timeoutMs = payload.timeoutMs === undefined ? config.defaultExecTimeoutMs : parsePositiveInteger(payload.timeoutMs, "timeoutMs");
    const image = payload.image === undefined ? undefined : parseNonEmptyString(payload.image, "image");
    const ttlSeconds = payload.ttlSeconds === undefined ? undefined : parsePositiveInteger(payload.ttlSeconds, "ttlSeconds");
    const requestedSandboxId = payload.sandboxId === undefined ? undefined : parseNonEmptyString(payload.sandboxId, "sandboxId");

    return executeTaskCommand(taskId, {
      command,
      timeoutMs,
      image,
      ttlSeconds,
      requestedSandboxId
    });
  });

  server.post("/tasks/:id/ai-run", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    const payload = (request.body ?? {}) as RunTaskWithAiRequest;
    const promptFromRequest = payload.prompt === undefined ? undefined : parseNonEmptyString(payload.prompt, "prompt");
    const prompt = (promptFromRequest ?? task.prompt).trim();
    ensure(prompt.length > 0, "INVALID_REQUEST", "prompt is required", 400);
    const planning = buildAiPlanning(prompt);
    taskConversationStore.append({
      taskId,
      role: "user",
      kind: "prompt",
      content: prompt
    });
    taskConversationStore.append({
      taskId,
      role: "assistant",
      kind: "plan",
      content: `strategy=${planning.strategy} | command=${planning.command}`
    });
    const timeoutMs = payload.timeoutMs === undefined ? config.defaultExecTimeoutMs : parsePositiveInteger(payload.timeoutMs, "timeoutMs");
    const image = payload.image === undefined ? undefined : parseNonEmptyString(payload.image, "image");
    const ttlSeconds = payload.ttlSeconds === undefined ? undefined : parsePositiveInteger(payload.ttlSeconds, "ttlSeconds");
    const requestedSandboxId = payload.sandboxId === undefined ? undefined : parseNonEmptyString(payload.sandboxId, "sandboxId");
    const runResult = await executeTaskCommand(taskId, {
      command: planning.command,
      timeoutMs,
      image,
      ttlSeconds,
      requestedSandboxId,
      commandRole: "assistant"
    });

    return {
      ...runResult,
      planning
    };
  });

  server.post("/tasks/:id/ai-plan", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    const payload = (request.body ?? {}) as RunTaskWithAiRequest;
    const promptFromRequest = payload.prompt === undefined ? undefined : parseNonEmptyString(payload.prompt, "prompt");
    const prompt = (promptFromRequest ?? task.prompt).trim();
    ensure(prompt.length > 0, "INVALID_REQUEST", "prompt is required", 400);
    const planning = buildAiPlanning(prompt);

    taskConversationStore.append({
      taskId,
      role: "user",
      kind: "prompt",
      content: prompt
    });
    taskConversationStore.append({
      taskId,
      role: "assistant",
      kind: "plan",
      content: `strategy=${planning.strategy} | command=${planning.command}`
    });

    return {
      task,
      planning
    };
  });

  server.get("/tasks/:id/files/list", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const path = parseQueryPathWithDefault(request.query, ".");
    const encodedPath = encodeURIComponent(path);
    const { task, sandbox } = resolveTaskWithSandbox(taskId);
    const files = await sandboxManager.callRuntime(sandbox, `/files/list?path=${encodedPath}`, { method: "GET" });

    return {
      task,
      sandbox: {
        sandboxId: sandbox.sandboxId
      },
      files
    };
  });

  server.get("/tasks/:id/files/read", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const path = parseQueryPath(request.query);
    const encodedPath = encodeURIComponent(path);
    const { task, sandbox } = resolveTaskWithSandbox(taskId);
    const file = await sandboxManager.callRuntime(sandbox, `/files/read?path=${encodedPath}`, { method: "GET" });

    return {
      task,
      sandbox: {
        sandboxId: sandbox.sandboxId
      },
      file
    };
  });

  server.get("/tasks/:id/preview", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const entryPath = parseQueryPathWithDefault(request.query, "index.html");
    const encodedPath = encodeURIComponent(entryPath);
    const { task, sandbox } = resolveTaskWithSandbox(taskId);

    try {
      const file = await sandboxManager.callRuntime<RuntimeFileReadResult>(sandbox, `/files/read?path=${encodedPath}`, { method: "GET" });
      return {
        task,
        sandbox: {
          sandboxId: sandbox.sandboxId
        },
        preview: {
          status: "ready",
          entryPath,
          contentType: "text/html",
          html: file.content
        }
      };
    } catch (error) {
      if (error instanceof AppError && error.code === "FILE_NOT_FOUND") {
        return {
          task,
          sandbox: {
            sandboxId: sandbox.sandboxId
          },
          preview: {
            status: "missing",
            entryPath,
            contentType: "text/html",
            html: ""
          }
        };
      }
      throw error;
    }
  });

  server.post("/tasks/:id/deploy", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const payload = (request.body ?? {}) as DeployTaskRequest;
    const target = parseDeployTarget(payload.target);
    const { task, sandbox } = resolveTaskWithSandbox(taskId);
    const deployment = createDeploymentRecord(task, sandbox.sandboxId, target);
    const history = deploymentHistory.get(taskId) ?? [];
    deploymentHistory.set(taskId, [deployment, ...history]);

    return {
      task,
      deployment
    };
  });

  server.get("/tasks/:id/deployments", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const { task } = resolveTaskWithSandbox(taskId);
    const limit = parseOptionalLimit(request.query);
    const clampedLimit = Math.max(1, Math.min(limit ?? 20, maxDeploymentHistoryLimit));
    const deployments = (deploymentHistory.get(taskId) ?? []).slice(0, clampedLimit);

    return {
      task,
      deployments
    };
  });

  server.get("/tasks/:id/deployments/latest", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const { task } = resolveTaskWithSandbox(taskId);
    const deployment = (deploymentHistory.get(taskId) ?? [])[0];
    if (!deployment) {
      throw new AppError("DEPLOYMENT_NOT_FOUND", `deployment for task ${taskId} does not exist`, 404);
    }

    return {
      task,
      deployment
    };
  });

  server.get("/tasks/:id/deployments/:deploymentId", async (request) => {
    const params = request.params as { id: string; deploymentId: string };
    const taskId = params.id;
    const deploymentId = params.deploymentId;
    const { task } = resolveTaskWithSandbox(taskId);
    const deployment = (deploymentHistory.get(taskId) ?? []).find((record) => record.deploymentId === deploymentId);
    if (!deployment) {
      throw new AppError("DEPLOYMENT_NOT_FOUND", `deployment ${deploymentId} for task ${taskId} does not exist`, 404);
    }

    return {
      task,
      deployment
    };
  });

  server.get("/tasks/:id/logs", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const { task, sandbox } = resolveTaskWithSandbox(taskId);
    const limit = parseOptionalLimit(request.query);
    const clampedLimit = Math.min(limit ?? 50, config.maxLogsLimit);
    const logs = await sandboxManager.callRuntime(sandbox, `/logs?limit=${clampedLimit}`, { method: "GET" });

    return {
      task,
      sandbox: {
        sandboxId: sandbox.sandboxId
      },
      logs
    };
  });

  server.get("/tasks/:id/conversations", async (request) => {
    const taskId = (request.params as { id: string }).id;
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    const limit = parseOptionalLimit(request.query);
    return {
      task,
      messages: taskConversationStore.list(taskId, limit ?? 100)
    };
  });

};

import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";
import { AppError, asAppError, ensure } from "./errors.js";
import { SandboxGarbageCollector } from "./gc.js";
import { K8sSandboxManager } from "./k8s.js";
import { ProjectTaskStore } from "./project-task-store.js";
import type { RuntimeRequestOptions } from "./runtime-client.js";
import { SandboxStore } from "./sandbox-store.js";
import type { ProjectType, SandboxRecord, SandboxStatus, TaskStatus, VerificationStatus } from "./types.js";

interface SandboxManager {
  createSandbox(image?: string, ttlSeconds?: number): Promise<SandboxRecord>;
  readSandboxStatus(record: SandboxRecord): Promise<SandboxStatus>;
  callRuntime<T>(record: SandboxRecord, path: string, options: RuntimeRequestOptions): Promise<T>;
  deleteSandbox(record: SandboxRecord): Promise<void>;
}

interface ServerDependencies {
  sandboxStore?: SandboxStore;
  projectTaskStore?: ProjectTaskStore;
  sandboxManager?: SandboxManager;
}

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

interface RuntimeExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  truncated: boolean;
}

interface RuntimeFileReadResult {
  path: string;
  content: string;
}

type AiPlanningStrategy = "html_scaffold" | "ts_scaffold" | "readme_seed";

interface AiPlanning {
  mode: "rule-based";
  prompt: string;
  strategy: AiPlanningStrategy;
  steps: string[];
  command: string;
}

interface DeploymentRecord {
  deploymentId: string;
  taskId: string;
  sandboxId: string;
  target: "k8s-sandbox";
  status: "ready" | "failed";
  message: string;
  logs: string[];
  previewPath: string;
  taskSnapshot: {
    taskStatus: TaskStatus;
    verificationStatus: VerificationStatus;
    planPath: string | null;
    summaryPath: string | null;
    commitHash: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

const projectTypes = new Set<ProjectType>(["web_app", "mobile_app", "mini_app", "agent", "workflow", "skill"]);
const taskStatuses = new Set<TaskStatus>(["pending", "running", "succeeded", "failed"]);
const verificationStatuses = new Set<VerificationStatus>(["not_run", "passed", "failed"]);
const deployTargets = new Set<DeploymentRecord["target"]>(["k8s-sandbox"]);
const maxDeploymentHistoryLimit = 50;
const taskUpdateFields = ["status", "planPath", "summaryPath", "sandboxId", "verificationStatus", "commitHash"] as const;
const htmlPromptKeywords = ["html", "网页", "页面", "preview", "landing"];
const tsPromptKeywords = ["typescript", "ts", "node", "脚本"];
const htmlScaffoldCommand = "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html";
const tsScaffoldCommand = "mkdir -p src && printf \"export const app = 'hello-from-ai';\\n\" > src/main.ts";
const readmeSeedCommand = "printf '# AI Task Output\\n' > README.md";

const parseQueryPath = (query: unknown): string => {
  if (!query || typeof query !== "object") {
    throw new AppError("INVALID_REQUEST", "query.path is required", 400);
  }
  const maybePath = (query as { path?: string }).path;
  ensure(typeof maybePath === "string" && maybePath.length > 0, "INVALID_REQUEST", "query.path is required", 400);
  return maybePath as string;
};

const parseQueryPathWithDefault = (query: unknown, defaultPath: string): string => {
  if (!query || typeof query !== "object") {
    return defaultPath;
  }
  const maybePath = (query as { path?: unknown }).path;
  if (maybePath === undefined) {
    return defaultPath;
  }
  ensure(typeof maybePath === "string" && maybePath.length > 0, "INVALID_REQUEST", "query.path must be a non-empty string", 400);
  return maybePath as string;
};

const parseOptionalLimit = (query: unknown): number | undefined => {
  if (!query || typeof query !== "object") {
    return undefined;
  }
  const raw = (query as { limit?: string }).limit;
  if (!raw) {
    return undefined;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
};

const parseProjectType = (value: unknown): ProjectType => {
  ensure(typeof value === "string" && projectTypes.has(value as ProjectType), "INVALID_REQUEST", "type must be one of web_app, mobile_app, mini_app, agent, workflow, skill", 400);
  return value as ProjectType;
};

const parseTaskStatus = (value: unknown): TaskStatus => {
  ensure(typeof value === "string" && taskStatuses.has(value as TaskStatus), "INVALID_REQUEST", "status must be one of pending, running, succeeded, failed", 400);
  return value as TaskStatus;
};

const parseVerificationStatus = (value: unknown): VerificationStatus => {
  ensure(typeof value === "string" && verificationStatuses.has(value as VerificationStatus), "INVALID_REQUEST", "verificationStatus must be one of not_run, passed, failed", 400);
  return value as VerificationStatus;
};

const parseNullableString = (value: unknown, fieldName: string): string | null => {
  ensure(value === null || typeof value === "string", "INVALID_REQUEST", `${fieldName} must be a string or null`, 400);
  return value as string | null;
};

const parseNonEmptyString = (value: unknown, fieldName: string): string => {
  ensure(typeof value === "string" && value.length > 0, "INVALID_REQUEST", `${fieldName} must be a non-empty string`, 400);
  return value as string;
};

const parsePositiveInteger = (value: unknown, fieldName: string): number => {
  ensure(Number.isInteger(value) && (value as number) > 0, "INVALID_REQUEST", `${fieldName} must be a positive integer`, 400);
  return value as number;
};

const parseDeployTarget = (value: unknown): DeploymentRecord["target"] => {
  ensure(value === undefined || typeof value === "string", "INVALID_REQUEST", "target must be a string", 400);
  if (value === undefined) {
    return "k8s-sandbox";
  }
  ensure(deployTargets.has(value as DeploymentRecord["target"]), "INVALID_REQUEST", "target must be k8s-sandbox", 400);
  return value as DeploymentRecord["target"];
};

const buildAiPlanning = (prompt: string): AiPlanning => {
  const normalizedPrompt = prompt.toLowerCase();
  if (htmlPromptKeywords.some((keyword) => normalizedPrompt.includes(keyword))) {
    return {
      mode: "rule-based",
      prompt,
      strategy: "html_scaffold",
      steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
      command: htmlScaffoldCommand
    };
  }

  if (tsPromptKeywords.some((keyword) => normalizedPrompt.includes(keyword))) {
    return {
      mode: "rule-based",
      prompt,
      strategy: "ts_scaffold",
      steps: ["分析自然语言目标", "识别为 TypeScript 脚手架场景", "生成 src/main.ts 初始化命令"],
      command: tsScaffoldCommand
    };
  }

  return {
    mode: "rule-based",
    prompt,
    strategy: "readme_seed",
    steps: ["分析自然语言目标", "未命中特定模板", "生成 README 占位命令"],
    command: readmeSeedCommand
  };
};

export const buildServer = (config: AppConfig, dependencies: ServerDependencies = {}): FastifyInstance => {
  const server = Fastify({
    logger: true
  });

  const sandboxStore = dependencies.sandboxStore ?? new SandboxStore();
  const projectTaskStore = dependencies.projectTaskStore ?? new ProjectTaskStore();
  const sandboxManager = dependencies.sandboxManager ?? new K8sSandboxManager(config);
  const deploymentHistory = new Map<string, DeploymentRecord[]>();
  const sandboxGc = new SandboxGarbageCollector({
    intervalMs: config.sandboxGcIntervalMs,
    store: sandboxStore,
    sandboxManager,
    logger: server.log
  });

  const resolveSandboxRecord = (sandboxId: string) => {
    const record = sandboxStore.get(sandboxId);
    if (!record) {
      throw new AppError("SANDBOX_NOT_FOUND", `sandbox ${sandboxId} does not exist`, 404);
    }
    return record;
  };

  const resolveTaskWithSandbox = (taskId: string) => {
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }
    if (!task.sandboxId) {
      throw new AppError("TASK_SANDBOX_NOT_BOUND", `task ${taskId} is not bound to a sandbox`, 409);
    }
    const sandbox = resolveSandboxRecord(task.sandboxId);
    return { task, sandbox };
  };

  const executeTaskCommand = async (
    taskId: string,
    options: {
      command: string;
      timeoutMs: number;
      image?: string;
      ttlSeconds?: number;
      requestedSandboxId?: string;
    }
  ) => {
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    let record: SandboxRecord | undefined;
    let createdSandbox = false;

    try {
      if (options.requestedSandboxId !== undefined) {
        record = resolveSandboxRecord(options.requestedSandboxId);
      } else {
        record = await sandboxManager.createSandbox(options.image, options.ttlSeconds);
        sandboxStore.save(record);
        createdSandbox = true;
      }

      projectTaskStore.updateTask(task.taskId, {
        status: "running",
        sandboxId: record.sandboxId,
        verificationStatus: "not_run"
      });

      const execution = await sandboxManager.callRuntime<RuntimeExecResult>(record, "/exec", {
        method: "POST",
        timeoutMs: options.timeoutMs,
        body: {
          command: options.command,
          timeoutMs: options.timeoutMs
        }
      });
      const succeeded = execution.exitCode === 0;
      const updatedTask = projectTaskStore.updateTask(task.taskId, {
        status: succeeded ? "succeeded" : "failed",
        verificationStatus: succeeded ? "passed" : "failed",
        sandboxId: record.sandboxId
      });

      return {
        task: updatedTask,
        sandbox: {
          sandboxId: record.sandboxId,
          created: createdSandbox
        },
        execution: {
          command: options.command,
          ...execution
        }
      };
    } catch (error) {
      if (!(error instanceof AppError && error.code === "SANDBOX_NOT_FOUND")) {
        projectTaskStore.updateTask(task.taskId, {
          status: "failed",
          sandboxId: record?.sandboxId ?? task.sandboxId,
          verificationStatus: "failed"
        });
      }
      throw error;
    }
  };

  server.get("/healthz", async () => ({
    status: "ok",
    service: "control-plane"
  }));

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
    const timeoutMs = payload.timeoutMs === undefined ? config.defaultExecTimeoutMs : parsePositiveInteger(payload.timeoutMs, "timeoutMs");
    const image = payload.image === undefined ? undefined : parseNonEmptyString(payload.image, "image");
    const ttlSeconds = payload.ttlSeconds === undefined ? undefined : parsePositiveInteger(payload.ttlSeconds, "ttlSeconds");
    const requestedSandboxId = payload.sandboxId === undefined ? undefined : parseNonEmptyString(payload.sandboxId, "sandboxId");
    const runResult = await executeTaskCommand(taskId, {
      command: planning.command,
      timeoutMs,
      image,
      ttlSeconds,
      requestedSandboxId
    });

    return {
      ...runResult,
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
    const now = new Date().toISOString();

    const deployment: DeploymentRecord = {
      deploymentId: `deploy_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
      taskId,
      sandboxId: sandbox.sandboxId,
      target,
      status: "ready",
      message: "deployment placeholder completed",
      logs: ["validate sandbox binding", "snapshot workspace metadata", "publish placeholder release"],
      previewPath: "index.html",
      taskSnapshot: {
        taskStatus: task.status,
        verificationStatus: task.verificationStatus,
        planPath: task.planPath,
        summaryPath: task.summaryPath,
        commitHash: task.commitHash
      },
      createdAt: now,
      updatedAt: now
    };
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

  server.addHook("onReady", async () => {
    sandboxGc.start();
  });

  server.addHook("onClose", async () => {
    sandboxGc.stop();
  });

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

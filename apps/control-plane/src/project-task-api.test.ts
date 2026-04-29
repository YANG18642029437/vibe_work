import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppConfig } from "./config.js";
import { AppError } from "./errors.js";
import { ProjectTaskStore } from "./project-task-store.js";
import { buildServer } from "./server.js";
import { SandboxStore } from "./sandbox-store.js";
import type { SandboxRecord } from "./types.js";

const testConfig: AppConfig = {
  host: "127.0.0.1",
  port: 8337,
  namespace: "vibe-work-test",
  runtimePort: 8080,
  defaultRuntimeImage: "runtime:local",
  sandboxReadyTimeoutMs: 1,
  sandboxPollIntervalMs: 1,
  defaultExecTimeoutMs: 1000,
  maxLogsLimit: 20,
  defaultTTLSeconds: 60,
  sandboxGcIntervalMs: 0
};

const createFakeSandboxRecord = (sandboxId = "sandbox_fake"): SandboxRecord => ({
  sandboxId,
  podName: `pod-${sandboxId}`,
  serviceName: `svc-${sandboxId}`,
  namespace: "vibe-work-test",
  image: "runtime:local",
  createdAt: new Date().toISOString(),
  ttlSeconds: 60
});

const createProjectAndTask = async (server: ReturnType<typeof buildServer>) => {
  const createProject = await server.inject({
    method: "POST",
    url: "/projects",
    payload: {
      name: "网页应用实验",
      type: "web_app",
      prompt: "创建一个任务管理网页应用"
    }
  });
  const project = createProject.json().project;
  const createTask = await server.inject({
    method: "POST",
    url: `/projects/${project.projectId}/tasks`,
    payload: {
      title: "生成初始版本",
      prompt: "按项目需求生成第一版实现"
    }
  });
  return {
    project,
    task: createTask.json().task
  };
};

test("project and task APIs create and read ledger records", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const createProject = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "网页应用实验",
        type: "web_app",
        prompt: "创建一个任务管理网页应用"
      }
    });
    assert.equal(createProject.statusCode, 200);
    const createdProject = createProject.json().project;
    assert.match(createdProject.projectId, /^project_/);

    const listProjects = await server.inject({ method: "GET", url: "/projects" });
    assert.equal(listProjects.statusCode, 200);
    assert.equal(listProjects.json().projects.length, 1);

    const readProject = await server.inject({ method: "GET", url: `/projects/${createdProject.projectId}` });
    assert.equal(readProject.statusCode, 200);
    assert.equal(readProject.json().project.projectId, createdProject.projectId);

    const createTask = await server.inject({
      method: "POST",
      url: `/projects/${createdProject.projectId}/tasks`,
      payload: {
        title: "生成初始版本",
        prompt: "按项目需求生成第一版实现"
      }
    });
    assert.equal(createTask.statusCode, 200);
    const createdTask = createTask.json().task;
    assert.match(createdTask.taskId, /^task_/);
    assert.equal(createdTask.projectId, createdProject.projectId);
    assert.equal(createdTask.status, "pending");

    const listTasks = await server.inject({ method: "GET", url: `/projects/${createdProject.projectId}/tasks` });
    assert.equal(listTasks.statusCode, 200);
    assert.equal(listTasks.json().tasks.length, 1);

    const readTask = await server.inject({ method: "GET", url: `/tasks/${createdTask.taskId}` });
    assert.equal(readTask.statusCode, 200);
    assert.equal(readTask.json().task.taskId, createdTask.taskId);
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command creates sandbox and marks task succeeded", async () => {
  const calls: string[] = [];
  const fakeManager = {
    async createSandbox() {
      calls.push("createSandbox");
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        exitCode: 0,
        stdout: "hello-from-task",
        stderr: "",
        durationMs: 3,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {
        command: "printf hello-from-task",
        image: "runtime:local",
        ttlSeconds: 60,
        timeoutMs: 1000
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.status, "succeeded");
    assert.equal(body.task.verificationStatus, "passed");
    assert.equal(body.task.sandboxId, "sandbox_fake");
    assert.equal(body.sandbox.sandboxId, "sandbox_fake");
    assert.equal(body.sandbox.created, true);
    assert.equal(body.execution.command, "printf hello-from-task");
    assert.equal(body.execution.stdout, "hello-from-task");
    assert.deepEqual(calls, ["createSandbox", "POST /exec"]);
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command marks task failed when command exits non-zero", async () => {
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime() {
      return {
        exitCode: 2,
        stdout: "",
        stderr: "boom",
        durationMs: 5,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {
        command: "exit 2"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.status, "failed");
    assert.equal(body.task.verificationStatus, "failed");
    assert.equal(body.execution.exitCode, 2);
    assert.equal(body.execution.stderr, "boom");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command reuses existing sandbox", async () => {
  const calls: string[] = [];
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_existing"));
  const fakeManager = {
    async createSandbox() {
      calls.push("createSandbox");
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        exitCode: 0,
        stdout: "reused",
        stderr: "",
        durationMs: 2,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {
        sandboxId: "sandbox_existing",
        command: "printf reused"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.status, "succeeded");
    assert.equal(body.task.sandboxId, "sandbox_existing");
    assert.equal(body.sandbox.created, false);
    assert.equal(body.execution.stdout, "reused");
    assert.deepEqual(calls, ["POST /exec"]);
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command rejects missing command", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {}
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command returns TASK_NOT_FOUND for missing task", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/tasks/task_missing/run-command",
      payload: {
        command: "printf hello"
      }
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "TASK_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/run-command returns SANDBOX_NOT_FOUND for missing sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {
        sandboxId: "sandbox_missing",
        command: "printf hello"
      }
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "SANDBOX_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/ai-run plans html scaffold command from prompt", async () => {
  const calls: string[] = [];
  const fakeManager = {
    async createSandbox() {
      calls.push("createSandbox");
      return createFakeSandboxRecord("sandbox_ai_html");
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string; body?: { command?: string } }) {
      calls.push(`${options.method} ${path}`);
      return {
        exitCode: 0,
        stdout: options.body?.command ?? "",
        stderr: "",
        durationMs: 2,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/ai-run`,
      payload: {
        prompt: "生成一个带标题的 index.html 页面",
        timeoutMs: 1000
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.status, "succeeded");
    assert.equal(body.task.verificationStatus, "passed");
    assert.equal(body.task.sandboxId, "sandbox_ai_html");
    assert.equal(body.sandbox.created, true);
    assert.equal(body.planning.mode, "rule-based");
    assert.equal(body.planning.strategy, "html_scaffold");
    assert.match(body.planning.command, /index\.html/);
    assert.equal(body.execution.command, body.planning.command);
    assert.deepEqual(calls, ["createSandbox", "POST /exec"]);
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/ai-run falls back to task prompt", async () => {
  const calls: string[] = [];
  const fakeManager = {
    async createSandbox() {
      calls.push("createSandbox");
      return createFakeSandboxRecord("sandbox_ai_ts");
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string; body?: { command?: string } }) {
      calls.push(`${options.method} ${path}`);
      return {
        exitCode: 0,
        stdout: options.body?.command ?? "",
        stderr: "",
        durationMs: 2,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const projectResponse = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "AI 任务实验",
        type: "web_app",
        prompt: "请生成 TypeScript 脚手架"
      }
    });
    const projectId = projectResponse.json().project.projectId as string;
    const taskResponse = await server.inject({
      method: "POST",
      url: `/projects/${projectId}/tasks`,
      payload: {
        title: "AI 生成任务",
        prompt: "请生成 TypeScript 脚手架并输出到 src/main.ts"
      }
    });
    const taskId = taskResponse.json().task.taskId as string;

    const response = await server.inject({
      method: "POST",
      url: `/tasks/${taskId}/ai-run`,
      payload: {}
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.planning.strategy, "ts_scaffold");
    assert.match(body.planning.command, /src\/main\.ts/);
    assert.equal(body.execution.command, body.planning.command);
    assert.deepEqual(calls, ["createSandbox", "POST /exec"]);
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/ai-run returns INVALID_REQUEST when prompt missing", async () => {
  const projectTaskStore = new ProjectTaskStore();
  const project = projectTaskStore.createProject({
    name: "empty prompt project",
    type: "web_app",
    prompt: "seed"
  });
  const task = projectTaskStore.createTask(project.projectId, {
    title: "empty prompt task",
    prompt: ""
  });

  const server = buildServer(testConfig, { projectTaskStore });
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/ai-run`,
      payload: {}
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/ai-plan returns planning without executing command", async () => {
  const calls: string[] = [];
  const fakeManager = {
    async createSandbox() {
      calls.push("createSandbox");
      return createFakeSandboxRecord("sandbox_should_not_create");
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string; body?: { command?: string } }) {
      calls.push(`${options.method} ${path}`);
      return {
        exitCode: 0,
        stdout: options.body?.command ?? "",
        stderr: "",
        durationMs: 2,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/ai-plan`,
      payload: {
        prompt: "生成一个带标题的 index.html 页面"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.task.status, "pending");
    assert.equal(body.task.sandboxId, null);
    assert.equal(body.planning.mode, "rule-based");
    assert.equal(body.planning.strategy, "html_scaffold");
    assert.match(body.planning.command, /index\.html/);
    assert.deepEqual(calls, []);

    const timeline = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/conversations?limit=10`
    });
    assert.equal(timeline.statusCode, 200);
    const timelineBody = timeline.json();
    assert.equal(timelineBody.messages.length, 2);
    assert.equal(timelineBody.messages[0].kind, "prompt");
    assert.equal(timelineBody.messages[1].kind, "plan");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/ai-plan returns INVALID_REQUEST when prompt missing", async () => {
  const projectTaskStore = new ProjectTaskStore();
  const project = projectTaskStore.createProject({
    name: "empty plan prompt project",
    type: "web_app",
    prompt: "seed"
  });
  const task = projectTaskStore.createTask(project.projectId, {
    title: "empty plan prompt task",
    prompt: ""
  });

  const server = buildServer(testConfig, { projectTaskStore });
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/ai-plan`,
      payload: {}
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/conversations returns timeline for ai-run", async () => {
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord("sandbox_conv_ai");
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime() {
      return {
        exitCode: 0,
        stdout: "",
        stderr: "",
        durationMs: 3,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };

  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const aiRun = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/ai-run`,
      payload: {
        prompt: "生成一个 index.html 页面"
      }
    });
    assert.equal(aiRun.statusCode, 200);

    const timeline = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/conversations?limit=10`
    });
    assert.equal(timeline.statusCode, 200);
    const body = timeline.json();
    assert.equal(body.messages.length, 4);
    assert.equal(body.messages[0].kind, "prompt");
    assert.equal(body.messages[1].kind, "plan");
    assert.equal(body.messages[2].kind, "command");
    assert.equal(body.messages[2].role, "assistant");
    assert.equal(body.messages[3].kind, "result");
    assert.match(body.messages[3].content, /exitCode=0/);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/conversations includes manual run-command records", async () => {
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord("sandbox_conv_cmd");
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime() {
      return {
        exitCode: 0,
        stdout: "ok",
        stderr: "",
        durationMs: 2,
        truncated: false
      };
    },
    async deleteSandbox() {}
  };

  const server = buildServer(testConfig, { sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const run = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/run-command`,
      payload: {
        command: "printf hello"
      }
    });
    assert.equal(run.statusCode, 200);

    const timeline = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/conversations?limit=10`
    });
    assert.equal(timeline.statusCode, 200);
    const body = timeline.json();
    assert.equal(body.messages.length, 2);
    assert.equal(body.messages[0].role, "user");
    assert.equal(body.messages[0].kind, "command");
    assert.equal(body.messages[0].content, "printf hello");
    assert.equal(body.messages[1].kind, "result");
    assert.match(body.messages[1].content, /stdout=ok/);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/logs reads runtime logs for bound sandbox", async () => {
  const calls: string[] = [];
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_logs"));
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        total: 1,
        logs: [
          {
            timestamp: "2026-04-28T09:40:00Z",
            type: "exec",
            command: "printf hello",
            exitCode: 0,
            durationMs: 3,
            message: "exec completed"
          }
        ]
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_logs"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/logs?limit=7`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.sandbox.sandboxId, "sandbox_logs");
    assert.equal(body.logs.total, 1);
    assert.equal(body.logs.logs[0].command, "printf hello");
    assert.deepEqual(calls, ["GET /logs?limit=7"]);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/logs rejects task without sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/logs`
    });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().error.code, "TASK_SANDBOX_NOT_BOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/logs returns TASK_NOT_FOUND for missing task", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const response = await server.inject({
      method: "GET",
      url: "/tasks/task_missing/logs"
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "TASK_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/logs returns SANDBOX_NOT_FOUND for missing sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_missing"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/logs`
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "SANDBOX_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/files/list reads workspace files for bound sandbox", async () => {
  const calls: string[] = [];
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_files"));
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        path: "/workspace/src",
        items: [
          {
            name: "index.ts",
            isDir: false,
            size: 42,
            modTime: "2026-04-28T10:00:00Z"
          }
        ]
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_files"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/files/list?path=src`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.sandbox.sandboxId, "sandbox_files");
    assert.equal(body.files.path, "/workspace/src");
    assert.equal(body.files.items[0].name, "index.ts");
    assert.deepEqual(calls, ["GET /files/list?path=src"]);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/files/read reads workspace file content for bound sandbox", async () => {
  const calls: string[] = [];
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_files_read"));
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        path: "/workspace/src/index.ts",
        content: "export const hello = 'world';"
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_files_read"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/files/read?path=src/index.ts`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.sandbox.sandboxId, "sandbox_files_read");
    assert.equal(body.file.path, "/workspace/src/index.ts");
    assert.equal(body.file.content, "export const hello = 'world';");
    assert.deepEqual(calls, ["GET /files/read?path=src%2Findex.ts"]);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/files/list rejects task without sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/files/list?path=.`
    });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().error.code, "TASK_SANDBOX_NOT_BOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/preview reads index html for bound sandbox", async () => {
  const calls: string[] = [];
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_preview"));
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
      calls.push(`${options.method} ${path}`);
      return {
        path: "/workspace/index.html",
        content: "<!doctype html><h1>Hello Preview</h1>"
      };
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_preview"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/preview`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.sandbox.sandboxId, "sandbox_preview");
    assert.equal(body.preview.status, "ready");
    assert.equal(body.preview.entryPath, "index.html");
    assert.equal(body.preview.contentType, "text/html");
    assert.equal(body.preview.html, "<!doctype html><h1>Hello Preview</h1>");
    assert.deepEqual(calls, ["GET /files/read?path=index.html"]);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/preview returns missing status when index html is absent", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_preview_missing"));
  const fakeManager = {
    async createSandbox() {
      return createFakeSandboxRecord();
    },
    async readSandboxStatus(record: SandboxRecord) {
      return {
        ...record,
        phase: "Running",
        podIP: "10.0.0.2",
        nodePort: null,
        nodeName: "node-a"
      };
    },
    async callRuntime() {
      throw new AppError("FILE_NOT_FOUND", "index.html does not exist", 404);
    },
    async deleteSandbox() {}
  };
  const server = buildServer(testConfig, { sandboxStore, sandboxManager: fakeManager });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_preview_missing"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/preview`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.preview.status, "missing");
    assert.equal(body.preview.entryPath, "index.html");
    assert.equal(body.preview.html, "");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/preview rejects task without sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/preview`
    });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().error.code, "TASK_SANDBOX_NOT_BOUND");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/deploy creates deployment record for bound sandbox", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy",
        status: "succeeded",
        verificationStatus: "passed",
        planPath: "docs/superpowers/plans/deploy-audit-plan.md",
        summaryPath: "docs/summaries/deploy-audit-summary.md",
        commitHash: "commit_for_deploy_audit"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`,
      payload: {
        target: "k8s-sandbox"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.deployment.taskId, task.taskId);
    assert.equal(body.deployment.sandboxId, "sandbox_deploy");
    assert.equal(body.deployment.target, "k8s-sandbox");
    assert.equal(body.deployment.status, "ready");
    assert.equal(body.deployment.message, "deployment placeholder completed");
    assert.equal(Array.isArray(body.deployment.logs), true);
    assert.equal(body.deployment.logs.length > 0, true);
    assert.equal(body.deployment.taskSnapshot.taskStatus, "succeeded");
    assert.equal(body.deployment.taskSnapshot.verificationStatus, "passed");
    assert.equal(body.deployment.taskSnapshot.planPath, "docs/superpowers/plans/deploy-audit-plan.md");
    assert.equal(body.deployment.taskSnapshot.summaryPath, "docs/summaries/deploy-audit-summary.md");
    assert.equal(body.deployment.taskSnapshot.commitHash, "commit_for_deploy_audit");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments/latest returns latest deployment", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_latest"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_latest"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const createDeployment = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`
    });
    assert.equal(createDeployment.statusCode, 200);
    const deploymentId = createDeployment.json().deployment.deploymentId;

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments/latest`
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.deployment.deploymentId, deploymentId);
    assert.equal(body.deployment.status, "ready");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments/latest returns DEPLOYMENT_NOT_FOUND without record", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_missing"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_missing"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const response = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments/latest`
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "DEPLOYMENT_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments/:deploymentId returns specific deployment detail", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_detail"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_detail",
        status: "succeeded",
        verificationStatus: "passed",
        planPath: "docs/superpowers/plans/deploy-detail-plan.md",
        summaryPath: "docs/summaries/deploy-detail-summary.md",
        commitHash: "commit_deploy_detail"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const createDeployment = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`,
      payload: {
        target: "k8s-sandbox"
      }
    });
    assert.equal(createDeployment.statusCode, 200);
    const deploymentId = createDeployment.json().deployment.deploymentId as string;

    const detailResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments/${deploymentId}`
    });

    assert.equal(detailResponse.statusCode, 200);
    const body = detailResponse.json();
    assert.equal(body.task.taskId, task.taskId);
    assert.equal(body.deployment.deploymentId, deploymentId);
    assert.equal(body.deployment.taskSnapshot.commitHash, "commit_deploy_detail");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments/:deploymentId returns DEPLOYMENT_NOT_FOUND for unknown id", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_detail_missing"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_detail_missing"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const detailResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments/deploy_missing`
    });

    assert.equal(detailResponse.statusCode, 404);
    assert.equal(detailResponse.json().error.code, "DEPLOYMENT_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments returns deployment history ordered by latest first", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_history"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_history",
        status: "running",
        verificationStatus: "not_run",
        planPath: "docs/superpowers/plans/deploy-history-first.md",
        summaryPath: null,
        commitHash: "commit_deploy_history_first"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const firstDeployment = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`
    });
    assert.equal(firstDeployment.statusCode, 200);
    const firstId = firstDeployment.json().deployment.deploymentId;

    const updateTaskSecond = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        status: "succeeded",
        verificationStatus: "passed",
        planPath: "docs/superpowers/plans/deploy-history-second.md",
        summaryPath: "docs/summaries/deploy-history-second-summary.md",
        commitHash: "commit_deploy_history_second"
      }
    });
    assert.equal(updateTaskSecond.statusCode, 200);

    const secondDeployment = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`
    });
    assert.equal(secondDeployment.statusCode, 200);
    const secondId = secondDeployment.json().deployment.deploymentId;

    const historyResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments`
    });

    assert.equal(historyResponse.statusCode, 200);
    const historyBody = historyResponse.json();
    assert.equal(historyBody.task.taskId, task.taskId);
    assert.equal(historyBody.deployments.length, 2);
    assert.equal(historyBody.deployments[0].deploymentId, secondId);
    assert.equal(historyBody.deployments[1].deploymentId, firstId);
    assert.equal(historyBody.deployments[0].taskSnapshot.commitHash, "commit_deploy_history_second");
    assert.equal(historyBody.deployments[0].taskSnapshot.planPath, "docs/superpowers/plans/deploy-history-second.md");
    assert.equal(historyBody.deployments[1].taskSnapshot.commitHash, "commit_deploy_history_first");
    assert.equal(historyBody.deployments[1].taskSnapshot.planPath, "docs/superpowers/plans/deploy-history-first.md");
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments applies limit query", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_limit"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_limit"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    await server.inject({ method: "POST", url: `/tasks/${task.taskId}/deploy` });
    await server.inject({ method: "POST", url: `/tasks/${task.taskId}/deploy` });

    const historyResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments?limit=1`
    });

    assert.equal(historyResponse.statusCode, 200);
    assert.equal(historyResponse.json().deployments.length, 1);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments returns empty array without record", async () => {
  const sandboxStore = new SandboxStore();
  sandboxStore.save(createFakeSandboxRecord("sandbox_deploy_empty"));
  const server = buildServer(testConfig, { sandboxStore });
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const updateTask = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        sandboxId: "sandbox_deploy_empty"
      }
    });
    assert.equal(updateTask.statusCode, 200);

    const historyResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments`
    });

    assert.equal(historyResponse.statusCode, 200);
    assert.equal(Array.isArray(historyResponse.json().deployments), true);
    assert.equal(historyResponse.json().deployments.length, 0);
  } finally {
    await server.close();
  }
});

test("GET /tasks/:id/deployments rejects task without sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const historyResponse = await server.inject({
      method: "GET",
      url: `/tasks/${task.taskId}/deployments`
    });

    assert.equal(historyResponse.statusCode, 409);
    assert.equal(historyResponse.json().error.code, "TASK_SANDBOX_NOT_BOUND");
  } finally {
    await server.close();
  }
});

test("POST /tasks/:id/deploy rejects task without sandbox", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const { task } = await createProjectAndTask(server);
    const response = await server.inject({
      method: "POST",
      url: `/tasks/${task.taskId}/deploy`
    });

    assert.equal(response.statusCode, 409);
    assert.equal(response.json().error.code, "TASK_SANDBOX_NOT_BOUND");
  } finally {
    await server.close();
  }
});

test("PATCH /tasks/:id updates execution metadata", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const createProject = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "网页应用实验",
        type: "web_app",
        prompt: "创建一个任务管理网页应用"
      }
    });
    const project = createProject.json().project;
    const createTask = await server.inject({
      method: "POST",
      url: `/projects/${project.projectId}/tasks`,
      payload: {
        title: "生成初始版本",
        prompt: "按项目需求生成第一版实现"
      }
    });
    const task = createTask.json().task;

    const response = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        status: "running",
        planPath: "docs/superpowers/plans/demo.md",
        summaryPath: "docs/summaries/demo-summary.md",
        sandboxId: "sandbox_123",
        verificationStatus: "passed",
        commitHash: "abc1234"
      }
    });

    assert.equal(response.statusCode, 200);
    const updated = response.json().task;
    assert.equal(updated.taskId, task.taskId);
    assert.equal(updated.status, "running");
    assert.equal(updated.planPath, "docs/superpowers/plans/demo.md");
    assert.equal(updated.summaryPath, "docs/summaries/demo-summary.md");
    assert.equal(updated.sandboxId, "sandbox_123");
    assert.equal(updated.verificationStatus, "passed");
    assert.equal(updated.commitHash, "abc1234");
    assert.notEqual(updated.updatedAt, task.updatedAt);
  } finally {
    await server.close();
  }
});

test("PATCH /tasks/:id rejects invalid status", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const createProject = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "网页应用实验",
        type: "web_app",
        prompt: "创建一个任务管理网页应用"
      }
    });
    const project = createProject.json().project;
    const createTask = await server.inject({
      method: "POST",
      url: `/projects/${project.projectId}/tasks`,
      payload: {
        title: "生成初始版本",
        prompt: "按项目需求生成第一版实现"
      }
    });
    const task = createTask.json().task;

    const response = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {
        status: "paused"
      }
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("PATCH /tasks/:id rejects empty payload", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const createProject = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "网页应用实验",
        type: "web_app",
        prompt: "创建一个任务管理网页应用"
      }
    });
    const project = createProject.json().project;
    const createTask = await server.inject({
      method: "POST",
      url: `/projects/${project.projectId}/tasks`,
      payload: {
        title: "生成初始版本",
        prompt: "按项目需求生成第一版实现"
      }
    });
    const task = createTask.json().task;

    const response = await server.inject({
      method: "PATCH",
      url: `/tasks/${task.taskId}`,
      payload: {}
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("PATCH /tasks/:id returns TASK_NOT_FOUND for missing task", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const response = await server.inject({
      method: "PATCH",
      url: "/tasks/task_missing",
      payload: {
        status: "running"
      }
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "TASK_NOT_FOUND");
  } finally {
    await server.close();
  }
});

test("project API rejects invalid project type", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/projects",
      payload: {
        name: "非法类型",
        type: "desktop_app",
        prompt: "创建一个桌面应用"
      }
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

test("task API returns PROJECT_NOT_FOUND for missing project", async () => {
  const server = buildServer(testConfig);
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/projects/project_missing/tasks",
      payload: {
        title: "生成初始版本",
        prompt: "按项目需求生成第一版实现"
      }
    });

    assert.equal(response.statusCode, 404);
    assert.equal(response.json().error.code, "PROJECT_NOT_FOUND");
  } finally {
    await server.close();
  }
});

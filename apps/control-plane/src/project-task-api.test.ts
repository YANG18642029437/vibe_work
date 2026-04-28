import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppConfig } from "./config.js";
import { buildServer } from "./server.js";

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

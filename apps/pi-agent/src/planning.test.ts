import assert from "node:assert/strict";
import { test } from "node:test";
import { buildConfig } from "./config.js";
import { buildServer } from "./server.js";

test("GET /healthz returns pi-agent status", async () => {
  const server = buildServer(buildConfig({}));
  await server.ready();

  try {
    const response = await server.inject({ method: "GET", url: "/healthz" });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { status: "ok", service: "pi-agent" });
  } finally {
    await server.close();
  }
});

test("POST /v1/planning/build returns rule-based html planning", async () => {
  const server = buildServer(buildConfig({ PI_AGENT_MODE: "rule-based" }));
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: {
        projectId: "project_1",
        taskId: "task_1",
        prompt: "生成一个 html 页面"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.mode, "pi-rule-based");
    assert.equal(body.strategy, "html_scaffold");
    assert.match(body.command, /index\.html/);
    assert.ok(body.steps.length >= 1);
    assert.equal(body.codeReferences[0]?.path, "index.html");
  } finally {
    await server.close();
  }
});

test("POST /v1/planning/build uses task context for rule-based planning", async () => {
  const server = buildServer(buildConfig({ PI_AGENT_MODE: "rule-based" }));
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: {
        projectId: "project_1",
        taskId: "task_1",
        prompt: "实现当前任务",
        context: {
          taskTitle: "生成 html 首页"
        }
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.prompt, "实现当前任务");
    assert.equal(body.strategy, "html_scaffold");
    assert.match(body.command, /index\.html/);
    assert.equal(body.codeReferences[0]?.path, "index.html");
  } finally {
    await server.close();
  }
});

test("POST /v1/planning/build rejects missing prompt", async () => {
  const server = buildServer(buildConfig({}));
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: {
        projectId: "project_1",
        taskId: "task_1",
        prompt: ""
      }
    });

    assert.equal(response.statusCode, 400);
    assert.equal(response.json().error.code, "INVALID_REQUEST");
  } finally {
    await server.close();
  }
});

import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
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
    assert.ok(typeof body.sessionKey === "string" && body.sessionKey.length > 0);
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
    assert.ok(typeof body.sessionKey === "string" && body.sessionKey.length > 0);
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

test("POST /v1/planning/build writes transcript by session key", async () => {
  const transcriptDir = await mkdtemp(path.join(tmpdir(), "pi-agent-transcripts-"));
  const sessionKey = "project_project_1__task_task_1";
  const server = buildServer(buildConfig({ PI_AGENT_MODE: "rule-based", PI_AGENT_TRANSCRIPT_DIR: transcriptDir }));
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: {
        projectId: "project_1",
        taskId: "task_1",
        sessionKey,
        prompt: "生成一个 html 页面"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.sessionKey, sessionKey);
    const transcriptPath = path.join(transcriptDir, `${sessionKey}.jsonl`);
    const transcriptContent = await readFile(transcriptPath, "utf8");
    const lines = transcriptContent.split("\n").filter(Boolean).map((line) => JSON.parse(line));
    assert.equal(lines[0].type, "session");
    assert.equal(lines[0].key, sessionKey);
    assert.equal(lines[2].customType, "planning_result");
    assert.equal(lines[2].data.strategy, "html_scaffold");
    assert.match(lines[2].data.command, /index\.html/);
  } finally {
    await server.close();
    await rm(transcriptDir, { recursive: true, force: true });
  }
});

test("POST /v1/planning/build exposes coding-agent runtime metadata and pi-style session entries", async () => {
  const transcriptDir = await mkdtemp(path.join(tmpdir(), "pi-agent-runtime-"));
  const sessionKey = "project_project_1__task_task_1";
  const server = buildServer(buildConfig({ PI_AGENT_MODE: "rule-based", PI_AGENT_TRANSCRIPT_DIR: transcriptDir }));
  await server.ready();

  try {
    const response = await server.inject({
      method: "POST",
      url: "/v1/planning/build",
      payload: {
        projectId: "project_1",
        taskId: "task_1",
        sessionKey,
        prompt: "生成一个 html 页面"
      }
    });

    assert.equal(response.statusCode, 200);
    const body = response.json();
    assert.equal(body.runtime.sessionKey, sessionKey);
    assert.ok(typeof body.runtime.sessionId === "string" && body.runtime.sessionId.length > 0);
    assert.deepEqual(body.runtime.tools, ["read", "write", "bash", "logs", "grep", "find", "ls"]);
    assert.ok(body.runtime.resources.some((resource: { type: string; loaded: boolean }) => (
      resource.type === "system_prompt" && resource.loaded
    )));
    assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "session_start"));
    assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "turn_start"));
    assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "planning_result"));
    assert.ok(body.runtime.events.some((event: { type: string }) => event.type === "turn_end"));

    const transcriptPath = path.join(transcriptDir, `${sessionKey}.jsonl`);
    const transcriptContent = await readFile(transcriptPath, "utf8");
    const lines = transcriptContent.split("\n").filter(Boolean).map((line) => JSON.parse(line));
    assert.equal(lines[0].type, "session");
    assert.equal(lines[0].version, 3);
    assert.equal(lines[1].type, "message");
    assert.equal(lines[1].message.role, "user");
    assert.equal(lines[2].type, "custom");
    assert.equal(lines[2].customType, "planning_result");
    assert.equal(lines[2].data.strategy, "html_scaffold");
  } finally {
    await server.close();
    await rm(transcriptDir, { recursive: true, force: true });
  }
});

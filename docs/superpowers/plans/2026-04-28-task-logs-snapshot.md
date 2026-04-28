# Task 执行日志快照 API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `GET /tasks/:id/logs`，让调用方可以按 task 读取其绑定 sandbox 的 runtime-agent 日志快照。

**Architecture:** 在 `server.ts` 中复用 `ProjectTaskStore` 查询 task、复用 `SandboxStore` 查询 sandbox、复用 `sandboxManager.callRuntime` 调用 `/logs`。测试继续使用 fake sandbox manager 和注入的 `SandboxStore`，不依赖真实 K8s。

**Tech Stack:** TypeScript、Fastify、Node `node:test`、tsx、pnpm、Go、Docker、K8s。

---

### Task 1: 编写失败测试

**Files:**
- Modify: `apps/control-plane/src/project-task-api.test.ts`

- [x] **Step 1: 增加成功读取日志测试**

新增测试：

```text
GET /tasks/:id/logs reads runtime logs for bound sandbox
```

测试步骤：

```ts
const sandboxStore = new SandboxStore();
sandboxStore.save(createFakeSandboxRecord("sandbox_logs"));
const calls: string[] = [];
const fakeManager = {
  async createSandbox() {
    return createFakeSandboxRecord();
  },
  async readSandboxStatus(record: SandboxRecord) {
    return { ...record, phase: "Running", podIP: "10.0.0.2", nodePort: null, nodeName: "node-a" };
  },
  async callRuntime(_record: SandboxRecord, path: string, options: { method: string }) {
    calls.push(`${options.method} ${path}`);
    return {
      total: 1,
      logs: [{ timestamp: "2026-04-28T09:40:00Z", type: "exec", command: "printf hello", exitCode: 0, durationMs: 3, message: "exec completed" }]
    };
  },
  async deleteSandbox() {}
};
```

创建 task 后先 `PATCH /tasks/:id` 设置 `sandboxId=sandbox_logs`，再调用：

```http
GET /tasks/:id/logs?limit=7
```

断言：

```ts
assert.equal(response.statusCode, 200);
assert.equal(body.task.taskId, task.taskId);
assert.equal(body.sandbox.sandboxId, "sandbox_logs");
assert.equal(body.logs.total, 1);
assert.equal(body.logs.logs[0].command, "printf hello");
assert.deepEqual(calls, ["GET /logs?limit=7"]);
```

- [x] **Step 2: 增加未绑定 sandbox 测试**

新增测试：

```text
GET /tasks/:id/logs rejects task without sandbox
```

创建 task 后直接调用 `GET /tasks/:id/logs`，断言：

```ts
assert.equal(response.statusCode, 409);
assert.equal(response.json().error.code, "TASK_SANDBOX_NOT_BOUND");
```

- [x] **Step 3: 增加缺失 task 和缺失 sandbox 测试**

覆盖：

```text
GET /tasks/:id/logs returns TASK_NOT_FOUND for missing task
GET /tasks/:id/logs returns SANDBOX_NOT_FOUND for missing sandbox
```

- [x] **Step 4: 运行测试确认失败**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
FAIL because GET /tasks/:id/logs does not exist yet
```

### Task 2: 实现 API

**Files:**
- Modify: `apps/control-plane/src/server.ts`

- [x] **Step 1: 新增 GET /tasks/:id/logs route**

放在 task routes 附近，逻辑：

```ts
server.get("/tasks/:id/logs", async (request) => {
  const taskId = (request.params as { id: string }).id;
  const task = projectTaskStore.getTask(taskId);
  if (!task) {
    throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
  }
  if (!task.sandboxId) {
    throw new AppError("TASK_SANDBOX_NOT_BOUND", `task ${taskId} is not bound to a sandbox`, 409);
  }

  const limit = parseOptionalLimit(request.query);
  const clampedLimit = Math.min(limit ?? 50, config.maxLogsLimit);
  const record = resolveSandboxRecord(task.sandboxId);
  const logs = await sandboxManager.callRuntime(record, `/logs?limit=${clampedLimit}`, { method: "GET" });

  return {
    task,
    sandbox: {
      sandboxId: record.sandboxId
    },
    logs
  };
});
```

- [x] **Step 2: 运行测试确认通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
all control-plane tests pass
```

### Task 3: 文档、K8s 验证、提交推送

**Files:**
- Modify: `README.md`
- Modify: `apps/control-plane/README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-logs-snapshot-summary.md`

- [x] **Step 1: 更新 API 文档和索引**

登记：

```text
docs/superpowers/specs/2026-04-28-task-logs-snapshot-design.md
docs/superpowers/plans/2026-04-28-task-logs-snapshot.md
docs/summaries/2026-04-28-task-logs-snapshot-summary.md
GET /tasks/:id/logs
```

- [x] **Step 2: 最终验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
cd apps/runtime-agent && docker build -t vibe-work-runtime-agent:local .
```

- [x] **Step 3: K8s smoke test**

启动 control-plane：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

用 HTTP 创建 project、task、run-command，再调用：

```http
GET /tasks/:id/logs?limit=5
```

验证日志中包含 `type=exec` 和 `command=printf hello-log-snapshot`，最后删除 sandbox。

- [x] **Step 4: 写 summary 和 handover**

summary 记录目标、实现、测试、K8s smoke test、限制和下一步；handover 更新当前进度和最近验证。

- [x] **Step 5: commit and push**

Run:

```bash
git add README.md apps/control-plane/README.md apps/control-plane/src/project-task-api.test.ts apps/control-plane/src/server.ts docs/superpowers/specs/2026-04-28-task-logs-snapshot-design.md docs/superpowers/plans/2026-04-28-task-logs-snapshot.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-logs-snapshot-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task logs snapshot api"
git push origin codex/coze-mvp-foundation
```

## Plan 自审

- 覆盖成功读取、未绑定 sandbox、缺失 task、缺失 sandbox 和 K8s smoke test。
- 无占位内容。
- 只新增只读日志 API，不扩散到流式日志、持久化或前端。

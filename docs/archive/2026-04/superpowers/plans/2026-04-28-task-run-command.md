# Task 最小命令执行编排 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 增加 `POST /tasks/:id/run-command`，让任务可以创建或复用 sandbox 执行一条命令并回写 task 状态。

**Architecture:** 在 `server.ts` 中增加可注入依赖和 task run route；抽出最小 `SandboxManager` 接口以便测试 fake；复用现有 `SandboxStore`、`ProjectTaskStore` 和 runtime-agent `/exec`。第一版保持同步执行，不引入队列、数据库或 AI 模型。

**Tech Stack:** TypeScript、Fastify、Node `node:test`、tsx、pnpm、Go、Docker、K8s。

---

### Task 1: 编写失败测试

**Files:**
- Modify: `apps/control-plane/src/project-task-api.test.ts`

- [x] **Step 1: 增加 fake sandbox manager**

在 `project-task-api.test.ts` 顶部测试配置下方增加测试辅助类型和函数：

```ts
const createFakeSandboxRecord = (sandboxId = "sandbox_fake") => ({
  sandboxId,
  podName: `pod-${sandboxId}`,
  serviceName: `svc-${sandboxId}`,
  namespace: "vibe-work-test",
  image: "runtime:local",
  createdAt: new Date().toISOString(),
  ttlSeconds: 60
});
```

并在测试中以内联对象实现：

```ts
const calls: string[] = [];
const fakeManager = {
  async createSandbox() {
    calls.push("createSandbox");
    return createFakeSandboxRecord();
  },
  async readSandboxStatus(record) {
    return {
      ...record,
      phase: "Running",
      podIP: "10.0.0.2",
      nodePort: null,
      nodeName: "node-a"
    };
  },
  async callRuntime(_record, path, options) {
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
```

- [x] **Step 2: 增加成功执行测试**

新增测试：

```text
POST /tasks/:id/run-command creates sandbox and marks task succeeded
```

断言：

```ts
assert.equal(response.statusCode, 200);
assert.equal(body.task.status, "succeeded");
assert.equal(body.task.verificationStatus, "passed");
assert.equal(body.task.sandboxId, "sandbox_fake");
assert.equal(body.sandbox.created, true);
assert.equal(body.execution.stdout, "hello-from-task");
assert.deepEqual(calls, ["createSandbox", "POST /exec"]);
```

- [x] **Step 3: 增加失败 exitCode 测试**

新增测试：

```text
POST /tasks/:id/run-command marks task failed when command exits non-zero
```

fake `callRuntime` 返回：

```ts
{
  exitCode: 2,
  stdout: "",
  stderr: "boom",
  durationMs: 5,
  truncated: false
}
```

断言 task `status=failed`、`verificationStatus=failed`、`execution.exitCode=2`。

- [x] **Step 4: 增加复用 sandbox 测试**

先通过注入的 `SandboxStore` 保存 `createFakeSandboxRecord("sandbox_existing")`，再调用：

```json
{
  "sandboxId": "sandbox_existing",
  "command": "printf reused"
}
```

断言 `sandbox.created=false`，且 fake manager 没有记录 `createSandbox`。

- [x] **Step 5: 增加错误测试**

覆盖：

```text
POST /tasks/:id/run-command rejects missing command
POST /tasks/:id/run-command returns TASK_NOT_FOUND for missing task
POST /tasks/:id/run-command returns SANDBOX_NOT_FOUND for missing sandbox
```

- [x] **Step 6: 运行测试确认失败**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
FAIL because buildServer does not accept injected dependencies and /tasks/:id/run-command does not exist yet
```

### Task 2: 实现可注入依赖

**Files:**
- Modify: `apps/control-plane/src/server.ts`

- [x] **Step 1: 增加 SandboxManager 接口和 ServerDependencies**

在 imports 下方增加：

```ts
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
```

- [x] **Step 2: 更新 buildServer 签名**

将：

```ts
export const buildServer = (config: AppConfig): FastifyInstance => {
```

改为：

```ts
export const buildServer = (config: AppConfig, dependencies: ServerDependencies = {}): FastifyInstance => {
```

并将内部实例创建改为：

```ts
const sandboxStore = dependencies.sandboxStore ?? new SandboxStore();
const projectTaskStore = dependencies.projectTaskStore ?? new ProjectTaskStore();
const sandboxManager = dependencies.sandboxManager ?? new K8sSandboxManager(config);
```

- [x] **Step 3: 运行测试确认仍失败在 route 缺失**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
run-command tests fail with route 404
```

### Task 3: 实现 task run route

**Files:**
- Modify: `apps/control-plane/src/server.ts`

- [x] **Step 1: 增加请求/响应类型**

新增：

```ts
interface RunTaskCommandRequest {
  sandboxId?: unknown;
  command?: unknown;
  image?: unknown;
  ttlSeconds?: unknown;
  timeoutMs?: unknown;
}

interface RuntimeExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  truncated: boolean;
}
```

- [x] **Step 2: 新增 payload 校验 helper**

新增：

```ts
const parsePositiveInteger = (value: unknown, fieldName: string): number => {
  ensure(Number.isInteger(value) && (value as number) > 0, "INVALID_REQUEST", `${fieldName} must be a positive integer`, 400);
  return value as number;
};
```

复用现有非空字符串校验风格处理 `command`、`sandboxId`、`image`。

- [x] **Step 3: 新增 POST /tasks/:id/run-command**

route 逻辑：

```ts
const task = projectTaskStore.getTask(taskId);
if (!task) throw new AppError("TASK_NOT_FOUND", ...);
// 校验 command / timeout / image / ttl / sandboxId
// sandboxId 存在则 resolveSandboxRecord
// sandboxId 不存在则 createSandbox -> sandboxStore.save(record)
// updateTask running/not_run/sandboxId
// callRuntime<RuntimeExecResult>(record, "/exec", ...)
// 根据 exitCode updateTask succeeded/failed + passed/failed
// catch 中 updateTask failed/failed 后重新 throw
```

返回：

```ts
return {
  task: updatedTask,
  sandbox: {
    sandboxId: record.sandboxId,
    created: createdSandbox
  },
  execution: {
    command,
    ...execution
  }
};
```

- [x] **Step 4: 运行测试确认通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
all control-plane tests pass
```

### Task 4: 文档、K8s 验证、提交推送

**Files:**
- Modify: `README.md`
- Modify: `apps/control-plane/README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-run-command-summary.md`

- [x] **Step 1: 更新 API 文档和索引**

登记：

```text
docs/superpowers/specs/2026-04-28-task-run-command-design.md
docs/superpowers/plans/2026-04-28-task-run-command.md
docs/summaries/2026-04-28-task-run-command-summary.md
POST /tasks/:id/run-command
```

- [x] **Step 2: 最终验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
cd apps/runtime-agent && docker build -t vibe-work-runtime-agent:local .
```

Expected:

```text
all commands exit code 0
```

- [x] **Step 3: K8s smoke test**

启动 control-plane：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

用 HTTP 创建 project、task、run-command，验证响应：

```text
task.status == succeeded
task.verificationStatus == passed
execution.stdout == hello-from-task
```

最后删除响应中的 sandbox。

- [x] **Step 4: 写 summary 和 handover**

summary 记录目标、实现、测试、K8s smoke test、限制和下一步；handover 更新当前进度和最近验证。

- [x] **Step 5: commit and push**

Run:

```bash
git add README.md apps/control-plane/README.md apps/control-plane/src/project-task-api.test.ts apps/control-plane/src/server.ts docs/superpowers/specs/2026-04-28-task-run-command-design.md docs/superpowers/plans/2026-04-28-task-run-command.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-run-command-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task run command api"
git push origin codex/coze-mvp-foundation
```

Expected:

```text
commit and push succeed
```

## Plan 自审

- 覆盖设计文档的 API、依赖注入、成功/失败状态回写、错误处理、Docker/K8s 验证要求。
- 没有 `TBD`、`TODO` 或未定路径。
- 本阶段只改 `server.ts` 和 API 测试，不扩散到数据库、队列或前端。

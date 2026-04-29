# Task 最小命令执行编排设计

日期：2026-04-28

## 背景

`control-plane` 已具备三类基础能力：

1. Project / Task 账本 API，可以创建和查询任务。
2. Task 执行元数据 API，可以记录 task 状态、sandbox、plan、summary、verification 和 commit。
3. Sandbox API，可以创建 K8s Pod sandbox，并通过 runtime-agent 执行命令和读取日志。

下一步需要把这些能力连起来，让 task 不只是账本记录，而是能触发一次最小执行。这个阶段对齐 Coze Code / Coze Coding 的“任务进入容器工作区执行并回写状态”体验，但保持 MVP 范围，只执行一条命令，不接 AI 模型、不做多步骤任务队列。

## 目标

1. 新增 task 级执行 API：`POST /tasks/:id/run-command`。
2. 当请求未指定 `sandboxId` 时，控制面自动创建 sandbox，并保存到 `SandboxStore`。
3. 当请求指定 `sandboxId` 时，控制面复用已有 sandbox；若不存在则返回 `SANDBOX_NOT_FOUND`。
4. 执行前将 task 更新为 `running`、`verificationStatus=not_run`，并记录 `sandboxId`。
5. 调用 runtime-agent `/exec` 执行命令。
6. 执行完成后根据 `exitCode` 回写：
   - `exitCode === 0`：`status=succeeded`、`verificationStatus=passed`
   - `exitCode !== 0`：`status=failed`、`verificationStatus=failed`
7. 如果 sandbox 创建或 runtime 调用抛错，将 task 回写为 `failed`、`verificationStatus=failed`，再继续向调用方返回错误。
8. 增加可注入依赖，使 API 测试可以用 fake sandbox manager 验证编排逻辑，不依赖真实 K8s。
9. 增加 Docker/K8s 级验证：通过本地 runtime-agent 镜像和 K8s sandbox 执行一次 task 命令。

## 非目标

- 不实现多命令 pipeline。
- 不接 AI 模型或自动生成代码。
- 不写入 plan / summary 文件内容。
- 不自动提交 git commit。
- 不增加数据库持久化。
- 不实现异步任务队列或后台 worker。
- 不新增前端页面。

## API 设计

新增：

```http
POST /tasks/:id/run-command
```

请求示例，自动创建 sandbox：

```json
{
  "command": "printf hello",
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 300,
  "timeoutMs": 5000
}
```

请求示例，复用已有 sandbox：

```json
{
  "sandboxId": "abc123",
  "command": "pwd && ls -la",
  "timeoutMs": 5000
}
```

响应示例：

```json
{
  "task": {
    "taskId": "task_xxx",
    "status": "succeeded",
    "sandboxId": "abc123",
    "verificationStatus": "passed"
  },
  "sandbox": {
    "sandboxId": "abc123",
    "created": true
  },
  "execution": {
    "command": "printf hello",
    "exitCode": 0,
    "stdout": "hello",
    "stderr": "",
    "durationMs": 12,
    "truncated": false
  }
}
```

## 字段规则

- `command` 必填，必须是非空字符串。
- `timeoutMs` 可选，必须是正整数；默认使用 `config.defaultExecTimeoutMs`。
- `image` 可选，必须是非空字符串；仅在自动创建 sandbox 时使用。
- `ttlSeconds` 可选，必须是正整数；仅在自动创建 sandbox 时使用。
- `sandboxId` 可选，必须是非空字符串；存在时复用已有 sandbox。

## 架构设计

### 依赖注入

为了让 task 执行编排可以在测试中不依赖真实 K8s，`buildServer` 增加第二个可选参数：

```ts
interface ServerDependencies {
  sandboxStore?: SandboxStore;
  projectTaskStore?: ProjectTaskStore;
  sandboxManager?: SandboxManager;
}
```

`SandboxManager` 是控制面需要的最小接口：

```ts
interface SandboxManager {
  createSandbox(image?: string, ttlSeconds?: number): Promise<SandboxRecord>;
  readSandboxStatus(record: SandboxRecord): Promise<SandboxStatus>;
  callRuntime<T>(record: SandboxRecord, path: string, options: RuntimeRequestOptions): Promise<T>;
  deleteSandbox(record: SandboxRecord): Promise<void>;
}
```

生产环境默认使用 `K8sSandboxManager`；测试可以注入 fake manager 和共享 store。

### 执行流程

```text
读取 task
  -> 校验请求
  -> 解析或创建 sandbox
  -> updateTask(running, not_run, sandboxId)
  -> callRuntime(/exec)
  -> 按 exitCode updateTask(succeeded/failed, passed/failed)
  -> 返回 task + sandbox + execution
```

### 错误处理

- task 不存在：`TASK_NOT_FOUND`。
- command 为空：`INVALID_REQUEST`。
- timeout/image/ttl/sandboxId 类型不合法：`INVALID_REQUEST`。
- 指定 sandbox 不存在：`SANDBOX_NOT_FOUND`。
- sandbox 创建失败：task 若存在则回写 `failed` / `failed`，错误透传。
- runtime-agent 调用失败：task 回写 `failed` / `failed`，错误透传。
- 命令本身返回非 0：HTTP 仍返回 200，因为 runtime-agent 成功执行了命令；task 状态为 `failed`，`execution.exitCode` 记录失败码。

## 测试策略

新增 API 测试：

1. `POST /tasks/:id/run-command` 自动创建 sandbox、执行命令，并将 task 标记为 succeeded/passed。
2. `POST /tasks/:id/run-command` 对非 0 exitCode 将 task 标记为 failed/failed。
3. `POST /tasks/:id/run-command` 可复用已有 sandbox，不重复创建 sandbox。
4. 缺失 command 返回 `INVALID_REQUEST`。
5. task 不存在返回 `TASK_NOT_FOUND`。
6. 指定 sandbox 不存在返回 `SANDBOX_NOT_FOUND`。

最终验证：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
cd apps/runtime-agent && docker build -t vibe-work-runtime-agent:local .
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

然后用 HTTP 创建 project、task，并调用 `POST /tasks/:id/run-command` 执行：

```bash
printf 'hello-from-task'
```

验证响应中 `task.status=succeeded`、`verificationStatus=passed`、`execution.stdout=hello-from-task`，最后删除 sandbox。

## 成功标准

1. task 可以触发一次最小 sandbox 命令执行。
2. task 状态和验证状态会随执行结果回写。
3. API 测试覆盖成功、失败、复用 sandbox 和校验错误。
4. 本地 Docker/K8s smoke test 能通过 task API 跑通 runtime-agent 命令。
5. README、plan、summary、handover 均登记。
6. 阶段完成后 commit 并 push 当前分支。

## 自审记录

- 无 `TBD`、`TODO` 或未定字段。
- 范围保持为单命令同步执行，不扩展到 AI、队列或前端。
- 依赖注入只为测试和编排边界服务，不改变现有生产默认行为。
- Docker/K8s 验证纳入成功标准，因为本阶段触碰 sandbox 执行链路。

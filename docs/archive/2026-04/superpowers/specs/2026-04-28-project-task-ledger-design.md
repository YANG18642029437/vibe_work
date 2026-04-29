# Project / Task 账本 API 设计

日期：2026-04-28

## 背景

`vibe_work` 已完成 K8s sandbox 执行层闭环，也完成 Coze Code 首页观察和路线图拆解。下一步需要把底层 sandbox API 升级为 Coze 风格工作台的后端基础：项目入口和任务中心。

本阶段不做 UI，不接数据库，不接 AI 模型调用。先在 control-plane 中提供内存态 Project / Task 账本 API，让后续主 Agent 可以把自然语言需求、执行计划、sandbox、验证结果、summary 和 commit 关联起来。

## 目标

1. 新增 Project 内存 store。
2. 新增 Task 内存 store。
3. 提供最小 Project / Task HTTP API。
4. 为后续持久化、任务执行编排和 UI 留出清晰数据结构。
5. 保持与现有 sandbox API 解耦，不破坏 create/write/exec/logs/delete 链路。
6. 增加 Node 单元测试和 Fastify API 测试。

## 非目标

- 不实现数据库持久化。
- 不实现 AI 模型调用。
- 不实现任务队列。
- 不实现 Web UI。
- 不自动创建 sandbox 或执行命令。
- 不实现权限、多租户和登录系统。

## 数据模型

### Project

```ts
interface ProjectRecord {
  projectId: string;
  name: string;
  type: "web_app" | "mobile_app" | "mini_app" | "agent" | "workflow" | "skill";
  prompt: string;
  createdAt: string;
  updatedAt: string;
}
```

### Task

```ts
type TaskStatus = "pending" | "running" | "succeeded" | "failed";
type VerificationStatus = "not_run" | "passed" | "failed";

interface TaskRecord {
  taskId: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  prompt: string;
  planPath: string | null;
  summaryPath: string | null;
  sandboxId: string | null;
  verificationStatus: VerificationStatus;
  commitHash: string | null;
  createdAt: string;
  updatedAt: string;
}
```

第一版只允许创建 `pending` task。后续执行编排阶段再扩展状态更新 API。

## API 设计

```http
POST /projects
GET  /projects
GET  /projects/:id
POST /projects/:id/tasks
GET  /projects/:id/tasks
GET  /tasks/:id
```

### POST /projects

请求：

```json
{
  "name": "网页应用实验",
  "type": "web_app",
  "prompt": "创建一个任务管理网页应用"
}
```

响应：

```json
{
  "project": {
    "projectId": "project_xxx",
    "name": "网页应用实验",
    "type": "web_app",
    "prompt": "创建一个任务管理网页应用",
    "createdAt": "2026-04-28T00:00:00.000Z",
    "updatedAt": "2026-04-28T00:00:00.000Z"
  }
}
```

### POST /projects/:id/tasks

请求：

```json
{
  "title": "生成初始版本",
  "prompt": "按项目需求生成第一版实现"
}
```

响应：

```json
{
  "task": {
    "taskId": "task_xxx",
    "projectId": "project_xxx",
    "title": "生成初始版本",
    "status": "pending",
    "prompt": "按项目需求生成第一版实现",
    "planPath": null,
    "summaryPath": null,
    "sandboxId": null,
    "verificationStatus": "not_run",
    "commitHash": null,
    "createdAt": "2026-04-28T00:00:00.000Z",
    "updatedAt": "2026-04-28T00:00:00.000Z"
  }
}
```

## 错误处理

- 缺少 `name`、`type`、`prompt`：`INVALID_REQUEST`。
- `type` 不在允许列表：`INVALID_REQUEST`。
- project 不存在：`PROJECT_NOT_FOUND`。
- task 不存在：`TASK_NOT_FOUND`。

错误响应沿用现有格式：

```json
{
  "error": {
    "code": "PROJECT_NOT_FOUND",
    "message": "project xxx does not exist"
  }
}
```

## 测试策略

新增测试：

1. `ProjectTaskStore` 可以创建、读取、列表 project。
2. `ProjectTaskStore` 可以为 project 创建 task，并按 project 列表。
3. 创建 task 时 project 不存在会返回错误。
4. API 可以创建 project。
5. API 可以创建 task 并读取 task。
6. API 对非法 project type 返回 `INVALID_REQUEST`。

本阶段不涉及 sandbox 执行链路，不强制运行 Docker/K8s 级验证；仍运行：

- `pnpm --filter @vibe-work/control-plane test`
- `pnpm --filter @vibe-work/control-plane build`
- `go test ./...`（runtime-agent，确认未影响 Go 侧）

## 成功标准

1. Project / Task 数据结构落地。
2. 最小 API 可通过 Fastify inject 测试验证。
3. 原 sandbox API 构建和测试不受影响。
4. README、plan 索引、summary 和 handover 已登记。
5. 阶段完成后 commit 并 push 当前分支。


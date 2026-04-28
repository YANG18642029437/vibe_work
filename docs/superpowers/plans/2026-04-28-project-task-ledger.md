# Project / Task 账本 API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 control-plane 增加内存态 Project / Task 账本 API，作为 Coze 风格项目管理和任务中心的后端基础。

**Architecture:** 新增 `project-task-store.ts` 管理 Project / Task 记录；扩展 `types.ts` 定义账本类型；在 `server.ts` 中挂载 `/projects` 和 `/tasks` API。第一版保持内存态，不接数据库、不自动执行 sandbox。

**Tech Stack:** TypeScript、Fastify、Node `node:test`、tsx、pnpm。

---

### Task 1: 编写失败测试

**Files:**
- Create: `apps/control-plane/src/project-task-store.test.ts`
- Create: `apps/control-plane/src/project-task-api.test.ts`

- [x] **Step 1: 写 store 测试**

创建 `project-task-store.test.ts`，覆盖创建 project、创建 task、project 不存在时报错。

- [x] **Step 2: 写 API 测试**

创建 `project-task-api.test.ts`，使用 `buildServer(testConfig).inject()` 覆盖：

```text
POST /projects
GET /projects
GET /projects/:id
POST /projects/:id/tasks
GET /projects/:id/tasks
GET /tasks/:id
invalid type -> INVALID_REQUEST
```

- [x] **Step 3: 运行测试确认失败**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
FAIL because project-task-store.ts and routes do not exist yet
```

### Task 2: 实现 store 与类型

**Files:**
- Modify: `apps/control-plane/src/types.ts`
- Create: `apps/control-plane/src/project-task-store.ts`

- [x] **Step 1: 增加类型**

在 `types.ts` 中增加：

```ts
export type ProjectType = "web_app" | "mobile_app" | "mini_app" | "agent" | "workflow" | "skill";
export type TaskStatus = "pending" | "running" | "succeeded" | "failed";
export type VerificationStatus = "not_run" | "passed" | "failed";
```

以及 `ProjectRecord`、`TaskRecord`。

- [x] **Step 2: 实现 ProjectTaskStore**

实现：

```ts
createProject(input)
listProjects()
getProject(projectId)
createTask(projectId, input)
listTasksByProject(projectId)
getTask(taskId)
```

ID 使用 `node:crypto` `randomUUID()`，前缀为 `project_`、`task_`。

- [x] **Step 3: store 测试通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
store tests pass; API tests still fail until routes exist
```

### Task 3: 实现 API

**Files:**
- Modify: `apps/control-plane/src/server.ts`

- [x] **Step 1: 创建 ProjectTaskStore**

在 `buildServer` 中创建：

```ts
const projectTaskStore = new ProjectTaskStore();
```

- [x] **Step 2: 添加请求校验**

实现 `parseProjectType` 和 project/task payload 校验。

- [x] **Step 3: 添加 API routes**

实现：

```http
POST /projects
GET /projects
GET /projects/:id
POST /projects/:id/tasks
GET /projects/:id/tasks
GET /tasks/:id
```

- [x] **Step 4: API 测试通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
all control-plane tests pass
```

### Task 4: 文档、验证、提交推送

**Files:**
- Modify: `README.md`
- Modify: `apps/control-plane/README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-project-task-ledger-summary.md`

- [x] **Step 1: 更新文档索引**

登记本阶段 spec、plan、summary 和 API。

- [x] **Step 2: 写 summary**

记录本阶段目标、完成内容、修改文件、测试命令、限制和下一步。

- [x] **Step 3: 最终验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected:

```text
all commands exit code 0
```

- [x] **Step 4: commit and push**

Run:

```bash
git add README.md apps/control-plane/README.md apps/control-plane/src/types.ts apps/control-plane/src/project-task-store.ts apps/control-plane/src/project-task-store.test.ts apps/control-plane/src/project-task-api.test.ts apps/control-plane/src/server.ts docs/superpowers/specs/2026-04-28-project-task-ledger-design.md docs/superpowers/plans/2026-04-28-project-task-ledger.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-project-task-ledger-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add project task ledger api"
git push origin codex/coze-mvp-foundation
```

Expected:

```text
commit and push succeed
```

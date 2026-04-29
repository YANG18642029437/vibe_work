# Task 工作区文件视图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 增加 workspace 文件列表和文件内容读取能力，并在 `apps/web` 工作台展示文件视图。

**Architecture:** control-plane 通过 task 的 `sandboxId` 解析 sandbox，再调用 runtime-agent `/files/list` 和 `/files/read`。前端 API client 新增 task files 方法，`App.tsx` 在任务执行后刷新文件列表并读取首个普通文件内容。

**Tech Stack:** Fastify、TypeScript、React、Vite、Vitest、node:test、Go runtime-agent、Docker/K8s smoke。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`，新增 task 文件 API。
- Modify: `apps/control-plane/src/project-task-api.test.ts`，新增 task files API 测试。
- Modify: `apps/web/src/types.ts`，新增文件类型。
- Modify: `apps/web/src/api.ts`，新增 `listTaskFiles` 和 `readTaskFile`。
- Modify: `apps/web/src/api.test.ts`，新增 API client 测试。
- Modify: `apps/web/src/App.tsx`，新增文件列表和文件内容区域。
- Modify: `apps/web/src/App.test.tsx`，新增页面文件视图主路径测试。
- Modify: `apps/web/src/styles.css`，新增文件视图样式。
- Modify: `README.md`、`docs/superpowers/plans/README.md`、`docs/summaries/README.md`、`docs/handover/2026-04-28-coze-mvp-active-context.md`。
- Create: `docs/summaries/2026-04-28-task-workspace-files-summary.md`。

### Task 1: control-plane task 文件 API

- [ ] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `GET /tasks/:id/files/list reads workspace files for bound sandbox`
- `GET /tasks/:id/files/read reads workspace file content for bound sandbox`
- `GET /tasks/:id/files/list rejects task without sandbox`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因路由未实现出现 404 或断言失败。

- [ ] **Step 2: 实现 API**

在 `server.ts` 新增：

- `GET /tasks/:id/files/list`
- `GET /tasks/:id/files/read`

复用 task 读取、sandbox 解析和 runtime 转发逻辑。

- [ ] **Step 3: 运行测试**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web API client 和页面文件视图

- [ ] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`，验证 `listTaskFiles` 和 `readTaskFile` 调用 `/api/tasks/:id/files/list?path=.` 与 `/api/tasks/:id/files/read?path=...`。

更新 `apps/web/src/App.test.tsx`，验证任务运行后页面展示文件名和文件内容。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因 API 或页面未实现失败。

- [ ] **Step 2: 实现类型和 API client**

在 `types.ts` 新增 `WorkspaceFileItem`、`TaskFilesResult`、`TaskFileContentResult`。

在 `api.ts` 新增：

```ts
export const listTaskFiles = async (taskId: string, path = "."): Promise<TaskFilesResult>;
export const readTaskFile = async (taskId: string, path: string): Promise<TaskFileContentResult>;
```

- [ ] **Step 3: 实现页面文件视图**

在 `App.tsx` 中：

- 增加 `workspaceFiles`、`selectedFile`、`fileContent` state。
- 任务运行成功且有 sandbox 时刷新文件列表。
- 列表中第一个普通文件自动读取内容。
- 点击文件名读取内容。

- [ ] **Step 4: 运行 web 测试**

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: web 测试通过。

### Task 3: 验证、K8s smoke 和文档收口

- [ ] **Step 1: 全量测试构建**

Run:

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected: 全部 exit code 0。

- [ ] **Step 2: Docker/K8s smoke**

Run:

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后创建 project/task，调用 `POST /tasks/:id/run-command` 生成文件，再调用 task files API 读取列表和内容，最后删除 sandbox。

- [ ] **Step 3: 更新文档**

更新 README、索引、summary 和 handover，记录验证结果。

- [ ] **Step 4: 提交并 push**

Run:

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-workspace-files-design.md docs/superpowers/plans/2026-04-28-task-workspace-files.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-workspace-files-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task workspace files view"
git push origin codex/coze-mvp-foundation
```

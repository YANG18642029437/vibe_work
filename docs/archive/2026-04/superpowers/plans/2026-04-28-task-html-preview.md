# Task HTML 预览入口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 增加最小 HTML 预览 API，并在 `apps/web` 工作台启用预览按钮和 iframe 展示。

**Architecture:** control-plane 通过 task 的 `sandboxId` 解析 sandbox，读取 runtime-agent `/files/read?path=index.html`，返回 ready/missing 预览状态。前端 API client 新增 `readTaskPreview`，`App.tsx` 点击预览后将返回 HTML 放入 iframe `srcDoc`。

**Tech Stack:** Fastify、TypeScript、React、Vite、Vitest、node:test、Go runtime-agent、Docker/K8s smoke。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`，新增 task preview API。
- Modify: `apps/control-plane/src/project-task-api.test.ts`，新增 task preview API 测试。
- Modify: `apps/web/src/types.ts`，新增预览类型。
- Modify: `apps/web/src/api.ts`，新增 `readTaskPreview`。
- Modify: `apps/web/src/api.test.ts`，新增 API client 测试。
- Modify: `apps/web/src/App.tsx`，启用预览按钮和 iframe 面板。
- Modify: `apps/web/src/App.test.tsx`，新增页面预览主路径测试。
- Modify: `apps/web/src/styles.css`，新增预览面板样式。
- Modify: `README.md`、`docs/superpowers/plans/README.md`、`docs/summaries/README.md`、`docs/handover/2026-04-28-coze-mvp-active-context.md`。
- Create: `docs/summaries/2026-04-28-task-html-preview-summary.md`。

### Task 1: control-plane task preview API

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `GET /tasks/:id/preview reads index html for bound sandbox`
- `GET /tasks/:id/preview returns missing status when index html is absent`
- `GET /tasks/:id/preview rejects task without sandbox`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因路由未实现出现 404 或断言失败。

- [x] **Step 2: 实现 API**

在 `server.ts` 新增：

- `GET /tasks/:id/preview`
- 默认入口：`index.html`
- `FILE_NOT_FOUND` 转换为 200 + `preview.status = "missing"`

- [x] **Step 3: 运行测试**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web preview API client 和页面入口

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`，验证 `readTaskPreview` 调用 `/api/tasks/:id/preview?path=index.html`。

更新 `apps/web/src/App.test.tsx`，验证任务运行后点击“预览”会展示 iframe。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因 API 或页面未实现失败。

- [x] **Step 2: 实现类型和 API client**

在 `types.ts` 新增 `TaskPreviewResult`。

在 `api.ts` 新增：

```ts
export const readTaskPreview = async (taskId: string, path = "index.html"): Promise<TaskPreviewResult>;
```

- [x] **Step 3: 实现页面预览入口**

在 `App.tsx` 中：

- 增加 `taskPreview`、`previewBusy` state。
- 切换项目、创建项目、重新运行任务时重置 preview。
- “预览”按钮在 selected task 有 sandbox 时可点击。
- 点击后读取 preview，`ready` 显示 iframe，`missing` 显示空状态。

- [x] **Step 4: 运行 web 测试**

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: web 测试通过。

### Task 3: 验证、Docker/K8s smoke 和文档收口

- [x] **Step 1: 全量测试构建**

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

- [x] **Step 2: Docker/K8s smoke**

Run:

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后创建 project/task，调用 `POST /tasks/:id/run-command` 生成 `index.html`，再调用 task preview API 读取 HTML，最后删除 sandbox。

- [x] **Step 3: 更新文档**

更新 README、索引、summary 和 handover，记录验证结果。

- [x] **Step 4: 提交并 push**

Run:

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-html-preview-design.md docs/superpowers/plans/2026-04-28-task-html-preview.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-html-preview-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task html preview"
git push origin codex/coze-mvp-foundation
```

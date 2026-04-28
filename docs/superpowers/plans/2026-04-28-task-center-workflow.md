# Task 中心工作流 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在前端实现同项目多任务创建与任务切换，并确保执行链路绑定当前选中 task。

**Architecture:** 复用 control-plane 现有 task 路由；web 新增 `createProjectTask` client、任务创建表单、当前 task 选中态与执行绑定。

**Tech Stack:** React、TypeScript、Vite、Vitest、Fastify。

---

## File Structure

- Create: `docs/superpowers/specs/2026-04-28-task-center-workflow-design.md`
- Create: `docs/superpowers/plans/2026-04-28-task-center-workflow.md`
- Modify: `apps/web/src/api.ts`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-center-workflow-summary.md`

### Task 1: API client 增量（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/web/src/api.test.ts` 新增 `createProjectTask` 路径与请求体断言。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因 `createProjectTask` 未实现失败。

- [x] **Step 2: 实现 API client**

在 `apps/web/src/api.ts` 增加：

- `createProjectTask(projectId, { title, prompt })`

- [x] **Step 3: 复跑测试**

```bash
pnpm --filter @vibe-work/web test
```

Expected: API 相关测试通过。

### Task 2: 任务中心交互（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/web/src/App.test.tsx` 新增场景：

1. 同项目创建后续 task。
2. 后续 task 自动选中。
3. 点击 `AI 执行` 命中新 task 的 `ai-run` 路由。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 页面逻辑未实现导致失败。

- [x] **Step 2: 实现前端**

在 `apps/web/src/App.tsx` 实现：

1. `selectedTaskId` 选中态。
2. 任务创建表单（title/prompt）。
3. 任务列表点击切换。
4. `runSelectedTask`、`runSelectedTaskWithAi` 等链路读取当前选中 task。

- [x] **Step 3: 复跑前端测试**

```bash
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
```

Expected: 前端测试与构建通过。

### Task 3: 全量验证、文档与提交

- [x] **Step 1: 全量验证**

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

- [x] **Step 2: 页面可用性验证**

优先 Browser Use；若 IAB 不可用，执行前端测试 + HTTP smoke 等价验证并记录在 summary/handover。

- [x] **Step 3: 更新文档**

新增 summary，并更新 README/索引/handover。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/web/src/App.tsx apps/web/src/App.test.tsx apps/web/src/api.ts apps/web/src/api.test.ts docs/superpowers/specs/2026-04-28-task-center-workflow-design.md docs/superpowers/plans/2026-04-28-task-center-workflow.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-center-workflow-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task center workflow for multi-task iteration"
git push origin codex/coze-mvp-foundation
```

# Task AI 先规划后执行入口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 `POST /tasks/:id/ai-plan` 和前端“AI 生成计划”入口，实现“先规划、后执行”的最小闭环。

**Architecture:** control-plane 与 control-plane-java 各自补齐 `ai-plan` 接口；web 新增 plan API 与按钮，展示 planning 但不执行 runtime 命令。

**Tech Stack:** Fastify、TypeScript、React、Vitest、Spring Boot、Maven（JDK 21）。

---

## File Structure

- Modify: `apps/control-plane/src/routes/task-routes.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`
- Modify: `apps/control-plane/README.md`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`
- Modify: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/lib/workbench/api.ts`
- Modify: `apps/web/src/hooks/use-workbench-page.ts`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.test.tsx`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/superpowers/specs/2026-04-29-task-ai-plan-entry-design.md`
- Create: `docs/summaries/2026-04-29-task-ai-plan-entry-summary.md`

### Task 1: control-plane 新增 ai-plan（TS）

- [x] **Step 1: 先写测试**

新增测试覆盖：

1. `POST /tasks/:id/ai-plan returns planning without executing command`
2. `POST /tasks/:id/ai-plan returns INVALID_REQUEST when prompt missing`

- [x] **Step 2: 实现接口**

在 task routes 增加 `POST /tasks/:id/ai-plan`：

1. 读取 task 和 prompt（请求优先，回退 task.prompt）；
2. 调用 `buildAiPlanning` 生成 planning；
3. 写入对话时间线 `prompt/plan`；
4. 返回 `{ task, planning }`；
5. 不执行 runtime 调用。

- [x] **Step 3: 运行验证**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane build
```

### Task 2: control-plane-java 对齐 ai-plan（JDK 21）

- [x] **Step 1: 实现接口**

在 `ProjectTaskController` 增加 `POST /tasks/{id}/ai-plan`，并提炼共用方法：

1. `resolveAiPrompt(...)`
2. `planningView(...)`

同时让 `ai-run` 复用同一套 prompt 解析和 planning 输出映射。

- [x] **Step 2: 运行验证**

```bash
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
```

### Task 3: web 增加“AI 生成计划”入口

- [x] **Step 1: API 与类型扩展**

1. 新增 `AiPlanningPayload`、`AiPlanResult`；
2. 新增 `runTaskWithAiPlan(taskId, prompt?)`。

- [x] **Step 2: 页面行为接入**

1. 新增 `planSelectedTaskWithAi`；
2. UI 增加“AI 生成计划”按钮；
3. plan 成功后刷新对话时间线并回填命令。

- [x] **Step 3: 运行验证**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

### Task 4: 文档与收尾

- [x] **Step 1: 更新文档索引与 handover**

1. 新增 spec/plan/summary 文档；
2. 更新 `README.md`、`docs/superpowers/plans/README.md`、`docs/summaries/README.md`；
3. 更新 `docs/handover/2026-04-28-coze-mvp-active-context.md`。

- [ ] **Step 2: commit + push**

```bash
git add -A
git commit -m "feat: add task ai-plan flow and plan-first web action"
git push origin codex/coze-mvp-foundation
```

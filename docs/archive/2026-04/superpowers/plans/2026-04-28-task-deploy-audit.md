# Task 部署审计快照 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 deployment 记录补齐 task 审计快照，让每次部署都可追溯到对应 task 的计划、总结、验证与 commit 信息。

**Architecture:** control-plane 在 deploy 时把 task 元数据固化为 `taskSnapshot` 写入 deployment；web 在部署面板与历史列表展示 snapshot 关键字段，避免用户跳出当前页面才能定位交付依据。

**Tech Stack:** Fastify、TypeScript、React、Vite、Vitest、node:test、Go runtime-agent、Docker/K8s smoke。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`
- Modify: `apps/web/src/types.ts`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Modify: `apps/web/src/styles.css`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-deploy-audit-summary.md`

### Task 1: control-plane 审计快照（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `POST /tasks/:id/deploy snapshots task execution metadata`
- `GET /tasks/:id/deployments keeps per-deployment task snapshots`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因 `taskSnapshot` 未实现而失败。

- [x] **Step 2: 实现后端**

在 `apps/control-plane/src/server.ts`：

1. 新增 deployment `taskSnapshot` 类型；
2. `POST /tasks/:id/deploy` 读取当前 task 元数据并写入 snapshot；
3. `GET /tasks/:id/deployments/latest` 与 `GET /tasks/:id/deployments` 透传 snapshot。

- [x] **Step 3: 运行后端测试**

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web 审计展示（先红后绿）

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`：mock 返回增加 `taskSnapshot`。  
更新 `apps/web/src/App.test.tsx`：部署后页面出现 commit 或 verification 审计字段。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因页面尚未渲染审计字段而失败。

- [x] **Step 2: 实现前端**

在 `apps/web/src/types.ts` 增加 `taskSnapshot` 类型。  
在 `apps/web/src/App.tsx` 增加审计展示区（latest + history），空值显示“未设置”。  
在 `apps/web/src/styles.css` 补齐审计块样式。

- [x] **Step 3: 运行前端测试**

```bash
pnpm --filter @vibe-work/web test
```

Expected: web 测试通过。

### Task 3: 验证、smoke、文档与提交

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

- [x] **Step 2: Docker/K8s smoke**

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 流程：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（绑定 sandbox）
4. `PATCH /tasks/:id`（写入 plan/summary/verification/commit）
5. `POST /tasks/:id/deploy`
6. `GET /tasks/:id/deployments/latest` 与 `GET /tasks/:id/deployments`
7. `DELETE /sandboxes/:sandboxId`

- [x] **Step 3: 更新文档**

补 summary，更新 README、索引与 handover。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-deploy-audit-design.md docs/superpowers/plans/2026-04-28-task-deploy-audit.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-deploy-audit-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task deployment audit snapshot"
git push origin codex/coze-mvp-foundation
```

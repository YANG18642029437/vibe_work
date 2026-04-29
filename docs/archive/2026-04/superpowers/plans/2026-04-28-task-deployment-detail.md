# Task 部署详情视图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 增加按 `deploymentId` 查询单条部署详情能力，并在前端历史列表中实现详情切换查看。

**Architecture:** control-plane 新增 `GET /tasks/:id/deployments/:deploymentId`；web 新增 deployment detail API client 与历史选中态详情面板。

**Tech Stack:** Fastify、TypeScript、React、Vite、Vitest、node:test、Go runtime-agent、Docker/K8s smoke。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`
- Modify: `apps/web/src/types.ts`
- Modify: `apps/web/src/api.ts`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-deployment-detail-summary.md`

### Task 1: control-plane 部署详情 API（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `GET /tasks/:id/deployments/:deploymentId returns specific deployment detail`
- `GET /tasks/:id/deployments/:deploymentId returns DEPLOYMENT_NOT_FOUND for unknown id`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因详情路由未实现而失败（404）。

- [x] **Step 2: 实现后端**

在 `apps/control-plane/src/server.ts` 新增：

- `GET /tasks/:id/deployments/:deploymentId`
- 在当前 task 历史中按 ID 查找记录并返回；
- 未命中返回 `DEPLOYMENT_NOT_FOUND`。

- [x] **Step 3: 运行后端测试**

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web 部署详情切换（先红后绿）

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`：

- 覆盖 `readTaskDeploymentDetail(taskId, deploymentId)` 请求路径。

更新 `apps/web/src/App.test.tsx`：

- 覆盖点击历史记录后显示所选 deployment 详情。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因 API client 或页面逻辑未实现而失败。

- [x] **Step 2: 实现前端**

在 `apps/web/src/types.ts` 增加部署详情结果类型（或复用现有部署结果类型）；  
在 `apps/web/src/api.ts` 增加 `readTaskDeploymentDetail`；  
在 `apps/web/src/App.tsx` 增加历史选中态、详情拉取逻辑与详情渲染。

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
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 流程：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`
4. `POST /tasks/:id/deploy`（至少两次）
5. `GET /tasks/:id/deployments`
6. `GET /tasks/:id/deployments/:deploymentId`
7. `DELETE /sandboxes/:sandboxId`

- [x] **Step 3: 更新文档**

新增 summary，更新 README、索引与 handover。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-deployment-detail-design.md docs/superpowers/plans/2026-04-28-task-deployment-detail.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-deployment-detail-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task deployment detail view flow"
git push origin codex/coze-mvp-foundation
```

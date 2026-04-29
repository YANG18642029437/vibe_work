# Task 部署入口占位执行记录 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为工作台补齐 task 级部署入口：control-plane 提供 deploy 占位记录 API，前端“部署”按钮可触发并展示结果。

**Architecture:** control-plane 使用内存 `Map<taskId, deployment>` 记录 latest 部署状态，`POST /tasks/:id/deploy` 生成占位部署结果，`GET /tasks/:id/deployments/latest` 返回当前记录。web 侧新增 `deployTask` / `readLatestDeployment` API client，并在页面显示部署面板。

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
- Modify: `apps/web/src/styles.css`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-deploy-placeholder-summary.md`

### Task 1: control-plane deploy API（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `POST /tasks/:id/deploy creates deployment record for bound sandbox`
- `GET /tasks/:id/deployments/latest returns latest deployment`
- `GET /tasks/:id/deployments/latest returns DEPLOYMENT_NOT_FOUND without record`
- `POST /tasks/:id/deploy rejects task without sandbox`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因 deploy API 未实现而失败。

- [x] **Step 2: 实现 API**

在 `server.ts` 增加：

1. `DeploymentRecord` 结构和内存 store。
2. `POST /tasks/:id/deploy`：
   - 验证 task + sandbox；
   - 生成占位部署记录并写入 store。
3. `GET /tasks/:id/deployments/latest`：
   - 返回对应 task 最新部署记录；
   - 无记录返回 `DEPLOYMENT_NOT_FOUND`。

- [x] **Step 3: 运行测试**

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web 部署入口（先红后绿）

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`：

- 覆盖 `deployTask` 和 `readLatestTaskDeployment`。

更新 `apps/web/src/App.test.tsx`：

- 运行任务后点击“部署”，页面出现部署面板并显示 `deployment placeholder completed`。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因 API client 或页面入口未实现失败。

- [x] **Step 2: 实现 API 和类型**

在 `apps/web/src/types.ts` 新增部署相关类型；在 `api.ts` 新增：

- `deployTask(taskId, target?)`
- `readLatestTaskDeployment(taskId)`

- [x] **Step 3: 实现页面**

在 `apps/web/src/App.tsx`：

- 启用“部署”按钮（有 sandbox 可点）。
- 新增部署 state + busy 状态。
- 点击后调用 deploy API 并展示部署结果。
- 项目切换/创建/重新运行任务时清理旧部署状态。

在 `apps/web/src/styles.css` 增加部署面板样式。

- [x] **Step 4: 运行 web 测试**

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
4. `POST /tasks/:id/deploy`
5. `GET /tasks/:id/deployments/latest`
6. `DELETE /sandboxes/:sandboxId`

- [x] **Step 3: 更新文档**

新增 summary，更新 README、索引和 handover，记录验证与限制。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-deploy-placeholder-design.md docs/superpowers/plans/2026-04-28-task-deploy-placeholder.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-deploy-placeholder-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task deploy placeholder flow"
git push origin codex/coze-mvp-foundation
```

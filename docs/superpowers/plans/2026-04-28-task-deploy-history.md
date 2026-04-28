# Task 部署历史列表 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 部署入口补齐“历史列表”能力，支持回看多次部署记录并在前端工作台展示。

**Architecture:** control-plane 侧把部署存储从单条 latest 调整为按 task 聚合的历史数组，新增 `GET /tasks/:id/deployments` 列表接口；web 侧新增部署历史 API client 与面板列表展示，并与部署动作联动刷新。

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
- Create: `docs/summaries/2026-04-28-task-deploy-history-summary.md`

### Task 1: control-plane 部署历史 API（先红后绿）

- [x] **Step 1: 写失败测试**

在 `apps/control-plane/src/project-task-api.test.ts` 新增：

- `GET /tasks/:id/deployments returns deployment history ordered by latest first`
- `GET /tasks/:id/deployments applies limit query`
- `GET /tasks/:id/deployments returns empty array without records`
- `GET /tasks/:id/deployments rejects task without sandbox`

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: 因列表接口未实现而失败（404）。

- [x] **Step 2: 实现 API**

在 `apps/control-plane/src/server.ts`：

1. 将部署存储改为 `Map<taskId, DeploymentRecord[]>`。
2. `POST /tasks/:id/deploy`：
   - 新部署记录插入历史数组头部。
3. `GET /tasks/:id/deployments/latest`：
   - 从历史数组第 1 条读取。
4. 新增 `GET /tasks/:id/deployments`：
   - 解析 `limit`（默认 20，最大 50）；
   - 返回倒序历史列表（最新在前）；
   - 无记录返回空数组。

- [x] **Step 3: 运行后端测试**

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: control-plane 测试通过。

### Task 2: web 部署历史面板（先红后绿）

- [x] **Step 1: 写失败测试**

更新 `apps/web/src/api.test.ts`：

- 覆盖 `readTaskDeploymentHistory` 请求路径与返回结构。

更新 `apps/web/src/App.test.tsx`：

- 覆盖“运行任务后点击部署，页面显示部署历史列表项”。

Run:

```bash
pnpm --filter @vibe-work/web test
```

Expected: 因历史 API client 或页面未实现而失败。

- [x] **Step 2: 实现 API 与类型**

在 `apps/web/src/types.ts` 新增部署历史结果类型；在 `apps/web/src/api.ts` 新增：

- `readTaskDeploymentHistory(taskId, limit?)`

- [x] **Step 3: 实现页面**

在 `apps/web/src/App.tsx`：

1. 新增部署历史 state。
2. task 切换（且已绑定 sandbox）时拉取历史。
3. 部署成功后刷新历史列表。
4. 面板展示最近部署详情 + 历史列表。

在 `apps/web/src/styles.css` 增加部署历史列表样式。

- [x] **Step 4: 运行前端测试**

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
4. `POST /tasks/:id/deploy` 两次
5. `GET /tasks/:id/deployments`（校验长度与顺序）
6. `GET /tasks/:id/deployments/latest`（校验等于第 1 条）
7. `DELETE /sandboxes/:sandboxId`

- [x] **Step 3: 更新文档**

新增 summary，更新 README、索引与 handover。

- [x] **Step 4: 提交并 push**

```bash
git add README.md apps/control-plane/src/server.ts apps/control-plane/src/project-task-api.test.ts apps/web/src docs/superpowers/specs/2026-04-28-task-deploy-history-design.md docs/superpowers/plans/2026-04-28-task-deploy-history.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-deploy-history-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task deployment history flow"
git push origin codex/coze-mvp-foundation
```

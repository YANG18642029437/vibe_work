# Task 部署历史列表完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

补齐 task 级部署历史能力：不仅能查看 latest，还能回看同一 task 的多次部署记录，并在工作台页面展示历史列表。

## 完成内容

1. control-plane 部署存储从单条 latest 升级为按 task 聚合的历史数组。
2. 新增 `GET /tasks/:id/deployments`，支持 `limit` 查询（默认 20，最大 50）。
3. `POST /tasks/:id/deploy` 每次触发都会生成新记录并插入历史头部（最新优先）。
4. `GET /tasks/:id/deployments/latest` 保持兼容，从历史首条返回 latest。
5. web 新增 `readTaskDeploymentHistory` API client 与类型。
6. web 部署面板新增“部署历史（N）”列表，并在 task 切换和部署成功后自动刷新。

## 关键文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `apps/web/src/styles.css`
- `docs/superpowers/specs/2026-04-28-task-deploy-history-design.md`
- `docs/superpowers/plans/2026-04-28-task-deploy-history.md`

## TDD 记录

### 后端红测

新增失败测试：

- `GET /tasks/:id/deployments returns deployment history ordered by latest first`
- `GET /tasks/:id/deployments applies limit query`
- `GET /tasks/:id/deployments returns empty array without record`
- `GET /tasks/:id/deployments rejects task without sandbox`

运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：预期失败（新路由未实现，返回 404）。

### 前端红测

新增失败测试：

- `api.test.ts`：`readTaskDeploymentHistory`
- `App.test.tsx`：部署后出现“部署历史（1）”

运行：

```bash
pnpm --filter @vibe-work/web test
```

结果：预期失败（历史 API client 和页面历史渲染未实现）。

### 绿测

实现后复跑：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/web test
```

结果：

- `control-plane`：`tests 41`、`pass 41`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 6 passed`

## 构建与基础验证

```bash
git diff --check
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane build`：`tsc -p tsconfig.json` 成功
- `web build`：`vite build` 成功
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## Docker/K8s smoke

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `index.html` 并绑定 sandbox）
4. `POST /tasks/:id/deploy` 两次
5. `GET /tasks/:id/deployments?limit=10`
6. `GET /tasks/:id/deployments/latest`
7. `DELETE /sandboxes/:sandboxId`

关键结果：

```json
{
  "projectId": "project_4c13e6b23f40",
  "taskId": "task_6858218b859d",
  "sandboxId": "886358aa",
  "runExit": 0,
  "deploy1": "deploy_8a768c9deb08",
  "deploy2": "deploy_9ff6ad2b2e50",
  "historyCount": 2,
  "historyFirst": "deploy_9ff6ad2b2e50",
  "historySecond": "deploy_8a768c9deb08",
  "latest": "deploy_9ff6ad2b2e50",
  "latestMatched": true
}
```

结论：部署历史顺序与 latest 一致，sandbox 删除成功。

## 页面可用性验证

本阶段页面行为通过 React Testing Library 覆盖（运行任务后点击“部署”，出现部署历史列表并展示记录条目）。  
Browser Use IAB 本地后端本轮未单独启用，采用前端测试 + Docker/K8s smoke 作为等价可用性验证。

## 限制

1. 部署历史仍存储在 control-plane 进程内存，服务重启后会丢失。
2. 当前 deploy 仍为占位执行，不触发真实外部发布。

## 下一步建议

1. 在部署历史中补充 artifact 摘要（入口文件、文件哈希、任务快照）。
2. 增加部署记录详情 API（按 deploymentId 读取单条详情）。
3. 把自然语言入口串到“自动 run-command + 自动部署占位 + 历史刷新”链路。

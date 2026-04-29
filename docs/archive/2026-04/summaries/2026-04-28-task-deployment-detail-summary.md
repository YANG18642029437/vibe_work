# Task 部署详情视图完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

补齐 task 级部署详情能力：在已有部署历史基础上，支持按 `deploymentId` 查询单条详情，并在前端部署历史中点选查看对应详情。

## 完成内容

1. control-plane 新增 `GET /tasks/:id/deployments/:deploymentId`。
2. 新路由复用 task/sandbox 绑定校验，未命中时返回 `DEPLOYMENT_NOT_FOUND`。
3. web 新增 `readTaskDeploymentDetail(taskId, deploymentId)` API client 与类型。
4. web 部署历史列表改为可点击记录项，点击后拉取并展示目标 deployment 详情。
5. 部署面板详情显示消息、日志和审计快照（`taskStatus` / `verificationStatus` / `commit` / `plan` / `summary`）。

## 关键文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `docs/superpowers/specs/2026-04-28-task-deployment-detail-design.md`
- `docs/superpowers/plans/2026-04-28-task-deployment-detail.md`

## TDD 记录

### 后端红测

新增失败测试：

- `GET /tasks/:id/deployments/:deploymentId returns specific deployment detail`
- `GET /tasks/:id/deployments/:deploymentId returns DEPLOYMENT_NOT_FOUND for unknown id`

运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：预期失败（新路由未实现，返回 404）。

### 前端红测

新增失败测试：

- `api.test.ts`：`readTaskDeploymentDetail` 路径覆盖
- `App.test.tsx`：点击 `deploy_2` 后展示指定详情

运行：

```bash
pnpm --filter @vibe-work/web test
```

结果：预期失败（详情 API client 与页面交互逻辑未实现）。

### 绿测

实现后复跑：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/web test
```

结果：

- `control-plane`：`tests 46`、`pass 46`、`fail 0`
- `web`：`Test Files 2 passed`、`Tests 7 passed`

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
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`
4. `PATCH /tasks/:id`（回写 stage 元数据）
5. `POST /tasks/:id/deploy`（两次）
6. `GET /tasks/:id/deployments?limit=10`
7. `GET /tasks/:id/deployments/:deploymentId`
8. `DELETE /sandboxes/:sandboxId`

关键结果：

```json
{
  "projectId": "project_2bf352496b18",
  "taskId": "task_c32fc273fe6b",
  "sandboxId": "34bcbb0f",
  "runExitCode": 0,
  "deploy1": "deploy_cae5304f9a1d",
  "deploy2": "deploy_1b96d49901aa",
  "historyCount": 2,
  "detailId": "deploy_1b96d49901aa",
  "detailCommit": "smoke-detail-commit-2",
  "checks": {
    "historyCount": true,
    "historyLatestIsSecond": true,
    "detailCommit": true,
    "detailId": true
  }
}
```

结论：部署历史与部署详情接口联动正确，详情记录与最新 deploy 一致，sandbox 清理成功。

## 页面可用性验证

本阶段页面行为通过 React Testing Library 覆盖：部署后展示“部署历史（2）”，点击 `deploy_2` 后展示该 deployment 的详情消息、日志和审计快照。  
Browser Use IAB 本轮未单独启用，采用前端测试 + Docker/K8s smoke 作为等价可用性验证。

## 限制

1. deployment 记录仍保存在 control-plane 进程内存，服务重启后会丢失。
2. deploy 仍为占位执行，不触发真实外部发布平台。

## 下一步建议

1. 为 deployment 详情补充 workspace 文件摘要或 artifact 元信息。
2. 在前端部署详情面板加入“跳转预览”和“查看任务详情”的联动入口。
3. 将部署详情链路纳入后续数据库持久化方案。

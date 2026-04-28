# Task 部署入口占位执行记录设计

日期：2026-04-28

## 背景

`apps/web` 已有“部署”按钮，但当前为禁用占位状态。为了满足 Coze Code 风格工作台的最小用户闭环，需要补齐 task 级部署入口和可审计返回，先用本地占位执行记录验证前后端交互和阶段留痕，不直接接入外部云部署平台。

## 目标

1. 在 control-plane 增加 task 级部署占位 API：
   - `POST /tasks/:id/deploy`
   - `GET /tasks/:id/deployments/latest`
2. 部署记录至少包含：
   - `deploymentId`
   - `taskId`
   - `sandboxId`
   - `status`（`ready` 或 `failed`）
   - `target`（默认 `k8s-sandbox`）
   - `message`
   - `logs`
   - `createdAt` / `updatedAt`
3. 前端启用“部署”按钮，点击后调用 deploy API，并在页面展示部署结果面板。
4. 阶段验证包含单测、构建、页面可用性等价验证，以及一次 Docker/K8s smoke（task 运行后触发 deploy）。

## 非目标

- 不接入真实外部云厂商部署（例如 Vercel、Cloud Run、ECS）。
- 不做多环境发布策略、灰度、回滚或权限系统。
- 不实现 deployment 异步 worker 队列。

## API 设计

### POST /tasks/:id/deploy

请求体（可选）：

```json
{
  "target": "k8s-sandbox"
}
```

成功返回：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "deployment": {
    "deploymentId": "deploy_x",
    "taskId": "task_x",
    "sandboxId": "sandbox_x",
    "target": "k8s-sandbox",
    "status": "ready",
    "message": "deployment placeholder completed",
    "logs": [
      "validate sandbox binding",
      "snapshot workspace metadata",
      "publish placeholder release"
    ],
    "previewPath": "index.html",
    "createdAt": "2026-04-28T11:00:00.000Z",
    "updatedAt": "2026-04-28T11:00:00.000Z"
  }
}
```

错误：

- task 不存在：`TASK_NOT_FOUND` / 404
- task 未绑定 sandbox：`TASK_SANDBOX_NOT_BOUND` / 409
- sandbox 不存在：`SANDBOX_NOT_FOUND` / 404
- `target` 非法：`INVALID_REQUEST` / 400

### GET /tasks/:id/deployments/latest

成功返回：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "deployment": { "...同上..." }
}
```

错误：

- 无部署记录：`DEPLOYMENT_NOT_FOUND` / 404
- 其余 task/sandbox 错误同上

## 前端设计

1. “部署”按钮在 selected task 且已绑定 sandbox 时可点击。
2. 点击后调用 `POST /tasks/:id/deploy`，将返回结果渲染在“部署”面板。
3. 部署面板展示：
   - 状态（`ready` / `failed`）
   - target
   - message
   - logs
   - 时间戳
4. 切换项目、创建项目、重新运行任务时重置旧部署结果，避免跨 task 污染。

## 数据存储策略

采用 control-plane 进程内存存储（`Map<taskId, DeploymentRecord>`）作为 MVP：

- 优点：实现简单，适合当前本地实验闭环。
- 限制：control-plane 重启后部署记录丢失（在 summary 与 handover 留痕）。

## 验证要求

1. 先写失败测试，再实现 API / 前端。
2. 运行：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
3. 页面可用性：React Testing Library 覆盖“点击部署后看到部署面板”；Browser Use 后端若不可用，在 summary 记录并提供等价验证。
4. Docker/K8s smoke：创建 project/task -> run-command 绑定 sandbox -> deploy -> 删除 sandbox。

## 成功标准

1. task 部署 API 可用，且可读到 latest 部署记录。
2. 前端“部署”入口可交互并显示部署结果。
3. 测试、构建、smoke 全通过。
4. README、plan、summary、handover 完整更新并提交推送。

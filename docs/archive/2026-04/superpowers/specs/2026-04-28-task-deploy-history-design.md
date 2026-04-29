# Task 部署历史列表设计

日期：2026-04-28

## 背景

当前部署能力只支持 `GET /tasks/:id/deployments/latest`，用户只能看到最近一次部署结果，无法回看同一 task 的多次部署轨迹。为了让工作台更接近 Coze 风格“可追溯执行”体验，需要补齐 task 级部署历史列表能力，并在前端展示历史记录。

## 目标

1. control-plane 新增部署历史列表 API：`GET /tasks/:id/deployments`。
2. 保持 `POST /tasks/:id/deploy` 与 `GET /tasks/:id/deployments/latest` 兼容。
3. `POST /tasks/:id/deploy` 每次触发都生成新的部署记录，并保留历史。
4. 前端部署面板新增历史列表，默认展示最近记录在前。
5. 阶段验证包含单测、构建、前端可用性等价验证与 Docker/K8s smoke。

## 非目标

- 不接入真实云部署平台。
- 不实现部署异步队列、回滚策略、权限控制。
- 不引入持久化数据库，仍保持 MVP 的进程内存存储。

## API 设计

### POST /tasks/:id/deploy

行为保持不变，但从“覆盖 latest”调整为“追加历史并更新 latest”。

### GET /tasks/:id/deployments/latest

行为保持不变，返回该 task 最新一条部署记录。

错误保持：

- `TASK_NOT_FOUND` / 404
- `TASK_SANDBOX_NOT_BOUND` / 409
- `SANDBOX_NOT_FOUND` / 404
- `DEPLOYMENT_NOT_FOUND` / 404（无历史时）

### GET /tasks/:id/deployments

新增部署历史列表接口。

查询参数：

- `limit`（可选，默认 `20`，最大 `50`）

成功返回示例：

```json
{
  "task": {
    "taskId": "task_x",
    "sandboxId": "sandbox_x"
  },
  "deployments": [
    {
      "deploymentId": "deploy_new",
      "taskId": "task_x",
      "sandboxId": "sandbox_x",
      "target": "k8s-sandbox",
      "status": "ready",
      "message": "deployment placeholder completed",
      "logs": ["publish placeholder release"],
      "previewPath": "index.html",
      "createdAt": "2026-04-28T12:00:00.000Z",
      "updatedAt": "2026-04-28T12:00:00.000Z"
    },
    {
      "deploymentId": "deploy_old",
      "taskId": "task_x",
      "sandboxId": "sandbox_x",
      "target": "k8s-sandbox",
      "status": "ready",
      "message": "deployment placeholder completed",
      "logs": ["snapshot workspace metadata"],
      "previewPath": "index.html",
      "createdAt": "2026-04-28T11:30:00.000Z",
      "updatedAt": "2026-04-28T11:30:00.000Z"
    }
  ]
}
```

列表接口在“无记录”时返回空数组 `deployments: []`，不返回 404，便于前端直接渲染空态。

## 存储策略

从单值 `Map<taskId, deployment>` 调整为数组：

- `Map<string, DeploymentRecord[]>`
- 新纪录插入数组头部，保持“最近优先”
- 读取 latest 时取数组第一个元素

限制与取舍：

- 服务重启后记录丢失（与现阶段内存模型一致）
- 单 task 历史可通过 `limit` 限制读取量

## 前端设计

1. 部署面板保留“最近一次部署详情”展示。
2. 新增“部署历史”列表，按时间倒序渲染，展示：
   - `deploymentId`
   - `status`
   - `target`
   - `createdAt`
3. 在以下时机刷新部署历史：
   - 点击“部署”成功后
   - 选中 task 变化且 task 已绑定 sandbox 时
4. 创建项目、切换项目、重新运行任务时重置旧历史，避免跨 task 污染。

## 验证要求

1. TDD：先补失败测试，再实现。
2. 命令验证：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
3. 前端可用性：优先 Browser Use；若本地不可连接，使用 React Testing Library 与 HTTP smoke 等价验证并在总结说明。
4. Docker/K8s smoke：project/task -> run-command -> deploy 两次 -> deployments 列表校验 -> delete sandbox。

## 成功标准

1. `GET /tasks/:id/deployments` 返回历史列表，支持 `limit`。
2. `GET /tasks/:id/deployments/latest` 与既有行为兼容。
3. 前端部署面板可展示历史并与部署动作联动。
4. 测试、构建、smoke 通过，文档与索引更新完成并提交推送。

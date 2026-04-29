# Task 部署详情视图设计

日期：2026-04-28

## 背景

当前系统已支持：

- `GET /tasks/:id/deployments`（历史列表）
- `GET /tasks/:id/deployments/latest`（最新记录）

但前端仍主要展示 latest，缺少“按 deploymentId 查看单条详情”的能力。为了更接近 Coze 风格交付追溯体验，需要补齐部署详情查询接口，并让用户在历史列表中点选查看详情。

## 目标

1. control-plane 新增部署详情 API：`GET /tasks/:id/deployments/:deploymentId`。
2. 前端部署历史列表支持点选任意记录并展示该记录详情。
3. 详情面板展示日志与审计快照（task status / verification / plan / summary / commit）。
4. 保持既有 `latest` 与 `history` 接口兼容。
5. 完成单测、构建、前端可用性等价验证、Docker/K8s smoke，并更新文档闭环。

## 非目标

1. 不接入数据库持久化部署历史。
2. 不实现真实发布平台回执或 artifact 存储。
3. 不改动 runtime-agent 行为。

## API 设计

### GET /tasks/:id/deployments/:deploymentId

请求参数：

- `id`：taskId
- `deploymentId`：部署记录 ID

成功返回示例：

```json
{
  "task": {
    "taskId": "task_x",
    "sandboxId": "sandbox_x"
  },
  "deployment": {
    "deploymentId": "deploy_123",
    "taskId": "task_x",
    "sandboxId": "sandbox_x",
    "target": "k8s-sandbox",
    "status": "ready",
    "message": "deployment placeholder completed",
    "logs": ["publish placeholder release"],
    "previewPath": "index.html",
    "taskSnapshot": {
      "taskStatus": "succeeded",
      "verificationStatus": "passed",
      "planPath": "docs/superpowers/plans/xxx.md",
      "summaryPath": "docs/summaries/xxx.md",
      "commitHash": "abc123"
    },
    "createdAt": "2026-04-28T12:00:00.000Z",
    "updatedAt": "2026-04-28T12:00:00.000Z"
  }
}
```

错误语义：

- task 不存在：`TASK_NOT_FOUND` / 404
- task 未绑定 sandbox：`TASK_SANDBOX_NOT_BOUND` / 409
- sandbox 不存在：`SANDBOX_NOT_FOUND` / 404
- deploymentId 不存在或不属于该 task：`DEPLOYMENT_NOT_FOUND` / 404

## 前端设计

1. 历史列表每条记录支持点击，点击后请求部署详情 API。
2. 新增 `selectedDeploymentId` + `selectedDeploymentDetail` 状态：
   - 默认选中历史第一条（最新）
   - task 切换时重置选中
3. 详情面板优先展示选中记录；无选中时回退 latest 或空态。
4. 详情面板显示：
   - deployment 基本信息（id/target/status/message/createdAt）
   - logs（逐行）
   - taskSnapshot（status/verification/commit/plan/summary）

## 验证要求

1. TDD：先红后绿。
2. 全量验证：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
3. 前端可用性：优先 Browser Use；不可用时采用测试与 HTTP smoke 等价验证并留痕。
4. Docker/K8s smoke：run-command -> deploy 两次 -> 按 deploymentId 查询详情 -> delete sandbox。

## 成功标准

1. `GET /tasks/:id/deployments/:deploymentId` 可按 task 返回单条部署详情。
2. 前端可从历史列表切换并查看对应部署详情。
3. 测试、构建、smoke 通过。
4. 设计/计划/总结/handover/README 索引更新，并完成 commit+push。

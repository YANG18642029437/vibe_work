# Task 部署审计快照设计

日期：2026-04-28

## 背景

当前部署记录已经支持 latest 与 history，但记录内容仍偏“执行结果”，缺少和 task 交付物（plan、summary、commit、验证状态）的强关联。用户在验收或回溯时，无法直接从 deployment 记录定位到该次发布对应的任务上下文。

## 目标

1. 为 deployment 记录增加 task 审计快照（task snapshot）字段。
2. 每次 `POST /tasks/:id/deploy` 都固化当前 task 元数据，而不是只返回部署状态。
3. 在前端部署面板与历史列表展示关键审计字段。
4. 保持现有部署 API 路径兼容，不引入外部依赖。

## 非目标

- 不接入外部审计系统或数据库。
- 不实现 RBAC、审批流、签名验签。
- 不实现 deployment 详情页路由（后续阶段再补）。

## 审计快照字段

新增 `taskSnapshot`：

```json
{
  "taskStatus": "succeeded",
  "verificationStatus": "passed",
  "planPath": "docs/superpowers/plans/xxx.md",
  "summaryPath": "docs/summaries/xxx-summary.md",
  "commitHash": "abc1234"
}
```

字段来源：部署触发时 `projectTaskStore.getTask(taskId)` 的即时值。

## API 设计

### POST /tasks/:id/deploy

返回结构保持原有字段，并新增：

```json
{
  "deployment": {
    "deploymentId": "deploy_x",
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
      "summaryPath": "docs/summaries/xxx-summary.md",
      "commitHash": "abc1234"
    },
    "createdAt": "2026-04-28T12:00:00.000Z",
    "updatedAt": "2026-04-28T12:00:00.000Z"
  }
}
```

### GET /tasks/:id/deployments/latest

返回值新增 `taskSnapshot`，其它行为保持不变。

### GET /tasks/:id/deployments

历史列表中每一条 deployment 都包含 `taskSnapshot`。

## 前端设计

1. 最新部署面板显示：
   - `commitHash`
   - `verificationStatus`
   - `planPath`
   - `summaryPath`
2. 历史列表每条记录显示：
   - `deploymentId`
   - `status`
   - `createdAt`
   - `commitHash`（可为空）
3. 空值文案统一为“未设置”。

## 验证要求

1. 先写失败测试，再实现（TDD）。
2. 后端测试覆盖：
   - deploy 返回包含 taskSnapshot。
   - 同一 task 多次部署时，history 记录保留各次快照差异。
3. 前端测试覆盖：
   - 部署后页面可展示审计字段（如 commitHash）。
4. 运行：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
5. Docker/K8s smoke：run-command -> patch task metadata -> deploy -> deployments/latest|history 校验 snapshot -> delete sandbox。

## 成功标准

1. deployment API 结果和历史都包含 taskSnapshot。
2. 前端可直接看到每次部署对应的 commit/plan/summary/verification。
3. 测试、构建、smoke 通过。
4. 设计/计划/总结/handover/README 索引完成留痕并提交推送。

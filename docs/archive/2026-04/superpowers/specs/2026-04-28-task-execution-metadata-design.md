# Task 执行元数据 API 设计

日期：2026-04-28

## 背景

Project / Task 账本 API 已经提供项目和任务的创建、查询能力。为了继续向 Coze 风格任务中心靠近，下一步需要让任务能记录执行过程中的关键元数据：

- 当前状态。
- 关联 sandbox。
- 执行计划文档路径。
- 总结文档路径。
- 验证状态。
- 阶段 commit hash。

本阶段仍不自动执行 sandbox 命令，也不接 AI 模型调用；它先补齐任务中心后端可观测字段和状态更新 API，为下一阶段“任务绑定 sandbox 并执行命令”做准备。

## 目标

1. 支持更新 task 执行状态。
2. 支持记录 `planPath`、`summaryPath`、`sandboxId`、`verificationStatus`、`commitHash`。
3. 更新后自动刷新 `updatedAt`。
4. 校验 `status` 和 `verificationStatus` 枚举值。
5. 对不存在的 task 返回 `TASK_NOT_FOUND`。
6. 增加 store 和 API 测试。

## 非目标

- 不自动创建 sandbox。
- 不自动执行命令。
- 不写文件到 plan 或 summary 路径。
- 不接数据库。
- 不实现任务队列。

## API 设计

新增：

```http
PATCH /tasks/:id
```

请求示例：

```json
{
  "status": "running",
  "sandboxId": "abc123",
  "planPath": "docs/superpowers/plans/2026-04-28-demo.md",
  "verificationStatus": "not_run"
}
```

完成阶段请求示例：

```json
{
  "status": "succeeded",
  "summaryPath": "docs/summaries/2026-04-28-demo-summary.md",
  "verificationStatus": "passed",
  "commitHash": "abc1234"
}
```

响应：

```json
{
  "task": {
    "taskId": "task_xxx",
    "projectId": "project_xxx",
    "title": "生成初始版本",
    "status": "succeeded",
    "prompt": "...",
    "planPath": "...",
    "summaryPath": "...",
    "sandboxId": "abc123",
    "verificationStatus": "passed",
    "commitHash": "abc1234",
    "createdAt": "...",
    "updatedAt": "..."
  }
}
```

## 字段规则

- `status` 可选，允许：`pending`、`running`、`succeeded`、`failed`。
- `verificationStatus` 可选，允许：`not_run`、`passed`、`failed`。
- `planPath`、`summaryPath`、`sandboxId`、`commitHash` 可选，允许字符串或 `null`。
- 请求体必须至少包含一个可更新字段。

## 测试策略

新增测试：

1. `ProjectTaskStore.updateTask` 可以更新状态、sandboxId、planPath、summaryPath、verificationStatus、commitHash。
2. 更新不存在 task 返回 `TASK_NOT_FOUND`。
3. `PATCH /tasks/:id` 可以更新并返回 task。
4. 非法 `status` 返回 `INVALID_REQUEST`。
5. 空请求体返回 `INVALID_REQUEST`。

验证命令：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

本阶段不直接触碰 sandbox 执行链路，不强制 Docker/K8s 验证。

## 成功标准

1. Task 可记录执行元数据。
2. API 和 store 测试通过。
3. 文档、summary、handover 和 README 均登记。
4. 阶段完成后 commit 并 push 当前分支。


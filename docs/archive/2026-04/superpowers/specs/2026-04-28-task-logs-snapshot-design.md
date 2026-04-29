# Task 执行日志快照 API 设计

日期：2026-04-28

## 背景

`POST /tasks/:id/run-command` 已经能创建或复用 sandbox 执行命令，并把执行结果回写到 task。为了继续靠近 Coze Code / Coze Coding 风格的任务中心与容器工作区体验，下一步需要让调用方能从 task 视角读取绑定 sandbox 的 runtime-agent 日志。

本阶段只做“日志快照”读取，不做流式日志、不做 WebSocket，也不持久化日志；目标是把现有 runtime-agent `/logs` 能力挂到 task 上，为后续工作台日志面板、AI 对话上下文和执行总结提供可观察数据。

## 目标

1. 新增 `GET /tasks/:id/logs`。
2. 根据 task 的 `sandboxId` 找到 sandbox，并调用 runtime-agent `/logs`。
3. 支持 `limit` query，并复用 control-plane 的 `maxLogsLimit` 上限。
4. task 不存在时返回 `TASK_NOT_FOUND`。
5. task 尚未绑定 sandbox 时返回 `TASK_SANDBOX_NOT_BOUND`。
6. task 绑定的 sandbox 不在 `SandboxStore` 中时返回 `SANDBOX_NOT_FOUND`。
7. 增加 API 测试和 K8s smoke test。

## 非目标

- 不实现实时日志流。
- 不保存日志到数据库。
- 不新增前端页面。
- 不记录“最近一次 execution”到 task 结构中。
- 不改变 runtime-agent `/logs` 的响应结构。

## API 设计

新增：

```http
GET /tasks/:id/logs?limit=20
```

响应示例：

```json
{
  "task": {
    "taskId": "task_xxx",
    "sandboxId": "abc123",
    "status": "succeeded",
    "verificationStatus": "passed"
  },
  "sandbox": {
    "sandboxId": "abc123"
  },
  "logs": {
    "total": 2,
    "logs": [
      {
        "timestamp": "2026-04-28T09:40:00Z",
        "type": "exec",
        "command": "printf hello",
        "exitCode": 0,
        "durationMs": 8,
        "message": "exec completed"
      }
    ]
  }
}
```

## 字段规则

- `limit` 可选，从 query 读取。
- 非正数或非数字时按默认值处理。
- 有效 `limit` 会被 `config.maxLogsLimit` 截断。
- task 的 `sandboxId` 必须非空。

## 错误处理

- task 不存在：`TASK_NOT_FOUND`，HTTP 404。
- task 未绑定 sandbox：`TASK_SANDBOX_NOT_BOUND`，HTTP 409。
- sandbox 不存在：`SANDBOX_NOT_FOUND`，HTTP 404。
- runtime-agent `/logs` 错误：沿用现有 `callRuntime` 错误透传。

## 测试策略

新增 API 测试：

1. `GET /tasks/:id/logs` 读取绑定 sandbox 的日志，并把 `limit` 传给 runtime-agent。
2. 未绑定 sandbox 的 task 返回 `TASK_SANDBOX_NOT_BOUND`。
3. task 不存在返回 `TASK_NOT_FOUND`。
4. task 绑定了不存在的 sandbox 时返回 `SANDBOX_NOT_FOUND`。

最终验证：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
cd apps/runtime-agent && docker build -t vibe-work-runtime-agent:local .
```

K8s smoke test：

1. 启动 control-plane。
2. 创建 project 和 task。
3. 调用 `POST /tasks/:id/run-command` 执行 `printf hello-log-snapshot`。
4. 调用 `GET /tasks/:id/logs?limit=5`。
5. 验证返回日志中包含 `type=exec` 和 `command=printf hello-log-snapshot`。
6. 删除 sandbox。

## 成功标准

1. task 级日志快照 API 可用。
2. API 测试覆盖成功、未绑定、缺失 task 和缺失 sandbox。
3. 本地测试、构建、Go 测试、Docker 构建、K8s smoke test 均通过。
4. README、plan、summary、handover 均登记。
5. 阶段完成后 commit 并 push 当前分支。

## 自审记录

- 无占位内容。
- 范围只读日志，不扩展到流式日志或持久化。
- 复用已有 `SandboxStore`、`ProjectTaskStore`、`callRuntime` 和 `parseOptionalLimit`，不引入新架构。

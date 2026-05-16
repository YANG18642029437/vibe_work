# Process Queue 协议

日期：2026-05-11  
状态：当前事实

## 作用

Process Queue 协议定义 `agent-dialog` 如何暴露单个 session 内的运行状态、消息队列、active run、queued message 取消和 active run timeout 结果。该协议用于避免 Web 在 provider 卡住、消息排队或 run 被取消时只能显示模糊的 Task running 状态。

## 边界

- `agent-dialog` 是 queue 和 process state 的生产端。
- Web 通过 sandbox 内 `agent-dialog` browser API 查询 queue、取消 queued message，并继续使用现有 interrupt API 中断 active run。
- control-plane 不调度 queue，不读取 queue 状态。
- queue 诊断快照位于 `<workspacePath>/.agent-state/process-state.json`。
- 第一版不跨进程重放 queued message；进程重启后未开始的队列允许丢弃。

## 状态

### Process state

| 状态 | 说明 |
|---|---|
| `idle` | 没有 active run，可以接收新消息 |
| `queued` | 没有 active run，但存在排队消息 |
| `running` | provider 正在执行 active run |
| `waiting_approval` | active run 等待用户审批 |
| `cancelling` | 正在取消 queued message 或中断 active run |
| `failed` | 最近一次 run 非预期失败，仍允许继续 enqueue |

### Run status

| 状态 | 说明 |
|---|---|
| `queued` | 已入队，尚未开始 provider run |
| `running` | provider run 已开始 |
| `waiting_approval` | provider run 等待审批 |
| `completed` | 正常完成 |
| `interrupted` | active run 被用户中断 |
| `cancelled` | queued message 在开始前被取消 |
| `timeout` | active run 超过 timeout |
| `failed` | provider 抛出非预期错误 |

## 持久化快照

`<stateRoot>/process-state.json`

```json
{
  "processState": "running",
  "externalSessionId": "45eb585c-b5bf-478f-8e65-872f67e04526",
  "activeRunId": "run_123",
  "activeMessageId": "msg_123",
  "activeStartedAt": "2026-05-11T12:00:00.000Z",
  "activeDeadlineAt": "2026-05-11T12:05:00.000Z",
  "queuedCount": 2,
  "queueUpdatedAt": "2026-05-11T12:01:00.000Z",
  "lastRun": {
    "runId": "run_122",
    "messageId": "msg_122",
    "status": "completed",
    "finishedAt": "2026-05-11T11:59:30.000Z"
  },
  "updatedAt": "2026-05-11T12:01:00.000Z"
}
```

## API

### Queue status

`GET /v1/sessions/:sessionId/queue`

响应：

```json
{
  "sessionId": "adlg_123",
  "processState": "running",
  "activeRun": {
    "runId": "run_123",
    "messageId": "msg_123",
    "status": "running",
    "startedAt": "2026-05-11T12:00:00.000Z",
    "deadlineAt": "2026-05-11T12:05:00.000Z"
  },
  "queuedCount": 1,
  "queuedMessages": [
    {
      "runId": "run_124",
      "messageId": "msg_124",
      "textPreview": "继续创建 test 文件夹",
      "status": "queued",
      "queuedAt": "2026-05-11T12:00:30.000Z",
      "position": 0
    }
  ],
  "lastRun": {
    "runId": "run_122",
    "messageId": "msg_122",
    "status": "completed",
    "finishedAt": "2026-05-11T11:59:30.000Z"
  },
  "updatedAt": "2026-05-11T12:00:30.000Z"
}
```

### Cancel queued message

`DELETE /v1/sessions/:sessionId/queue/:runId`

成功响应：

```json
{
  "cancelled": true,
  "runId": "run_124",
  "reason": "QUEUED_MESSAGE_CANCELLED"
}
```

错误：

| 状态码 | code | 场景 |
|---:|---|---|
| 404 | `SESSION_NOT_FOUND` | session 不存在 |
| 404 | `RUN_NOT_FOUND` | run 不在当前 queue 或 active run 中 |
| 409 | `ACTIVE_RUN_REQUIRES_INTERRUPT` | run 已经开始，必须调用 `/interrupt` |
| 500 | `QUEUE_OPERATION_FAILED` | 非预期 queue 操作失败 |

### Message enqueue response

`POST /v1/sessions/:sessionId/messages`

兼容现有字段，并增加 `queue`：

```json
{
  "accepted": true,
  "runId": "run_124",
  "queuedPosition": 1,
  "queue": {
    "queuedCount": 2,
    "processState": "running"
  }
}
```

## 事件

### queue_changed

```json
{
  "type": "queue_changed",
  "payload": {
    "processState": "running",
    "activeRunId": "run_123",
    "queuedCount": 1,
    "queuedRunIds": ["run_124"],
    "updatedAt": "2026-05-11T12:00:30.000Z"
  }
}
```

### turn.completed

`turn.completed.payload.status` 增加：

- `cancelled`
- `timeout`

## Timeout

`AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS` 控制 active run 外层超时。

规则：

1. 默认 `0`，表示关闭外层 timeout。
2. 大于 `0` 时，每个 active run 进入 `running` 后创建 deadline。
3. 超时后调用 active `AbortController.abort()`。
4. 状态回到 `idle`，并写入 `turn.completed status=timeout`。
5. 超时后的 provider 迟到事件不写入 transcript。

## 兼容规则

1. 旧 Web 忽略 `POST /messages` 响应中的 `queue` 字段。
2. 旧状态 `interrupting` 可被 API 映射为 `cancelling`。
3. 没有 queue 快照时，`GET /queue` 返回 `queuedCount=0` 和当前 `processState`。
4. 第一版不保证进程重启后恢复 queued message，但必须把重启前 active run 标记为失败诊断。

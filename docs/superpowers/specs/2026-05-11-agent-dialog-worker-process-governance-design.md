# Agent Dialog Worker / Process Governance 设计

日期：2026-05-11  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-session-index-metadata-design.md`
- `docs/protocols/session-runtime.md`
- `docs/protocols/process-queue.md`
- `docs/modules/agent-dialog/FLOWS.md`
- `docs/modules/web/FLOWS.md`

---

## 1. 背景

当前 `agent-dialog` 已经具备最小运行期治理能力：

1. `DialogProcess.queueMessage()` 会为每条消息生成 `runId`，并通过 `providerChain` 串行执行。
2. `process-state.json` 记录 `processState`、`externalSessionId` 和 `activeRunId`。
3. `interruptActiveRun()` 可以中断当前 provider run。
4. Web 可以从 SSE 和 session snapshot 看到 `idle`、`running`、`waiting_approval`、`interrupting`、`failed` 等状态。

但这个模型仍偏“能跑”，不够“可治理”：

1. 队列只返回 `queuedPosition`，后续无法查询队列长度、当前 active run 和排队消息。
2. 用户只能中断 active run，不能取消还没开始执行的 queued message。
3. provider 卡死、CLI 无输出或 SDK 未及时响应 abort 时，UI 可能长期显示 Task running。
4. `processState` 是自由字符串，缺少稳定协议和状态转换约束。
5. 进程恢复后只能看到当前状态，缺少最近一次失败、超时、取消原因等诊断字段。

Phase 5 需要先把单个 `agent-dialog` 进程内的 worker / queue / timeout 治理做稳。跨 sandbox 调度、完整 worker pool 和多租户 quota 暂不进入第一版。

## 2. 目标

1. 定义稳定的 process state 和 run state，避免 Web、agent-dialog、测试各自理解状态。
2. 提供 queue status API，让 Web 能看到 active run、queued count、queued messages 和最近完成结果。
3. 支持取消 queued message；active run 仍通过 interrupt API 处理。
4. 为 active run 增加 timeout，超时后写入 `turn.completed status=timeout` 和错误事件，并让状态回到可继续工作的 `idle`。
5. 将 queue/process 快照持久化到 `<stateRoot>/process-state.json`，用于刷新后诊断。
6. Web 能展示更准确的运行状态：排队、运行、等待审批、取消中、超时、失败。
7. 保持 control-plane 边界：control-plane 不调度 worker，只保留 session 指针和 sandbox 生命周期。

## 3. 非目标

1. 第一版不实现跨 sandbox worker pool。
2. 第一版不做任务优先级、抢占、配额和多租户限流。
3. 第一版不把 queued message 全量持久化后跨进程重放；进程崩溃后未开始的队列可以丢弃，但必须在状态中可诊断。
4. 第一版不替代 provider 自己的请求超时；`agent-dialog` timeout 是外层兜底。
5. 第一版不改 control-plane 数据库结构。
6. 第一版不做后台 cron 清理，只在 session create / restore / message enqueue 等入口执行轻量清理。

## 4. 推荐方案

第一版采用“内存队列可观测 + active run timeout + 队列取消”的局部治理方案：

```text
POST /messages
  -> DialogProcess.enqueue
    -> ProcessQueueStore 记录 queued item 摘要
    -> providerChain 串行消费
      -> run started
      -> active timeout timer
      -> provider events
      -> completed / failed / interrupted / timeout
        -> queue snapshot 持久化
        -> SSE status / queue_changed
          -> Web queue indicator
          -> Web cancel queued message
```

选择这个方案的原因：

1. 当前运行期已经是单进程单 session 串行消费，先把这条链路治理清楚，收益最大。
2. queue status 和 timeout 能直接解决“按钮一直转”“Task running 不结束”“排队不可见”这类体验问题。
3. 不引入全局 worker pool，避免过早把 `agent-dialog` 变成调度系统。
4. `<stateRoot>` 仍是 OpenSandbox workspace volume 下的唯一持久化边界。

暂不采用的方案：

1. **完整 worker pool**：需要容量、抢占、公平性、跨 session 选择策略，超出 MVP。
2. **control-plane 统一调度**：会让 Java 控制面接管 sandbox 内 provider 生命周期，边界变重。
3. **队列全量持久化并自动重放**：容易重复执行用户消息和文件修改，第一版只持久化诊断摘要。

## 5. 状态模型

### 5.1 Process state

`processState` 第一版收敛为：

| 状态 | 说明 |
|---|---|
| `idle` | 没有 active run，可以接收新消息 |
| `queued` | 没有 active run，但存在排队消息 |
| `running` | provider 正在执行 active run |
| `waiting_approval` | active run 等待用户审批 |
| `cancelling` | 正在取消 queued message 或中断 active run |
| `failed` | 最近一次 run 非预期失败，仍允许继续 enqueue |

兼容规则：

1. 旧状态 `interrupting` 在 API 输出中映射为 `cancelling`，内部可短期兼容。
2. `failed` 不是终止态，下一条消息入队后可进入 `queued` 或 `running`。
3. 等待审批时不触发 active run timeout；审批本身的超时后续单独设计。

### 5.2 Run state

每条用户消息对应一个 run：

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

## 6. 持久化快照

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

持久化规则：

1. 不保存完整用户消息正文，只保存 `runId`、`messageId`、状态和时间。
2. `queuedMessages` 只在 API 输出内展示当前内存队列摘要，第一版不落盘。
3. 进程重启后，如果旧快照显示 `running`，恢复时转换为 `failed`，`lastRun.status=failed`，原因是 `PROCESS_RESTARTED_DURING_RUN`。
4. 写入仍采用现有 `RuntimeStateStore` 的 JSON 文件风格。

## 7. API 设计

### 7.1 Queue status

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

### 7.2 Cancel queued message

`DELETE /v1/sessions/:sessionId/queue/:runId`

响应：

```json
{
  "cancelled": true,
  "runId": "run_124",
  "reason": "QUEUED_MESSAGE_CANCELLED"
}
```

规则：

1. 只能取消 `queued` 状态的 run。
2. 如果 `runId` 是 active run，返回 `409 ACTIVE_RUN_REQUIRES_INTERRUPT`，提示使用 `/interrupt`。
3. 如果 `runId` 不存在，返回 `404 RUN_NOT_FOUND`。
4. 取消成功后发送 `queue_changed` 和 `turn.completed status=cancelled` 事件。

### 7.3 Message enqueue 响应扩展

`POST /v1/sessions/:sessionId/messages` 保持兼容，增加字段：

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

旧 Web 忽略 `queue` 字段不受影响。

## 8. 事件设计

新增或收敛事件：

| 事件 | 说明 |
|---|---|
| `queue_changed` | queue 快照变化，Web 用于刷新状态 |
| `status` | 继续承载 `processState`，状态值收敛到新模型 |
| `turn.completed` | 增加 `status=cancelled`、`status=timeout` |
| `error` | timeout 或 queue 操作失败时记录可诊断错误 |

`queue_changed` payload：

```json
{
  "processState": "running",
  "activeRunId": "run_123",
  "queuedCount": 1,
  "queuedRunIds": ["run_124"],
  "updatedAt": "2026-05-11T12:00:30.000Z"
}
```

## 9. Timeout 策略

第一版引入 `AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS`：

1. 默认 `0` 表示关闭外层 timeout，避免改变现有长任务行为。
2. smoke 环境可设为 `300000`，即 5 分钟。
3. timeout 触发时调用 active `AbortController.abort()`。
4. provider 响应 abort 后写 `turn.completed status=timeout`。
5. provider 不响应 abort 时，`agent-dialog` 仍把状态切回 `idle`，并忽略后续迟到事件，避免 UI 永久卡住。

迟到事件规则：

1. 如果 event.runId 不等于当前 active run，且该 run 已标记 timeout / cancelled / interrupted，则丢弃 provider 迟到事件。
2. 丢弃时写 debug 日志，不写 transcript。

## 10. Web 展示

第一版 Web 只做轻量反馈：

1. 发送按钮旁展示 queue 状态：`运行中`、`排队 N`、`等待审批`、`取消中`、`失败`。
2. queued message 可以在小列表中取消。
3. active run 继续使用现有 interrupt 按钮。
4. timeout / failed 显示最近错误，并允许继续发送下一条消息。
5. 不做复杂任务管理页。

## 11. 安全与边界

1. queue API 沿用当前 session browser API 权限模型。
2. API 不暴露完整 prompt 文本，避免把历史消息复制到多个状态文件。
3. cancel queued message 不触碰 workspace 文件。
4. timeout 只是 runtime 治理，不承诺回滚 provider 已完成的文件修改。
5. control-plane 不读取 queue 状态。

## 12. 验收标准

1. 连续发送两条消息时，第二条进入 queue，`GET /queue` 能看到 queued message。
2. 取消 queued message 后，该 run 不会进入 provider，transcript 出现 `turn.completed status=cancelled`。
3. active run 超时后，状态回到 `idle`，Web 不再永久显示 Task running。
4. active run 仍使用 `/interrupt` 中断，queued run 使用 queue cancel，不混用。
5. 重启 `agent-dialog` 后，旧 `running` 快照被标记为失败诊断，不影响新消息发送。
6. Web 展示 queued count、active run、timeout / failed 状态，并通过测试覆盖。

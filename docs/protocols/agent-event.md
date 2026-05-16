# AgentEvent 协议

## 作用

`AgentEvent` 是 `agent-dialog` 向 Web 输出运行期状态的统一事件 envelope。它把 Codex、Claude 和 fake provider 的私有输出规范化，供 Web reducer 合并成 UI 状态。

## 当前事实来源

- 生产端类型：`apps/agent-dialog/src/events/agent-event.ts`
- Web 端类型：`apps/web/src/lib/agent-events/event-types.ts`
- Web 状态合并：`apps/web/src/lib/agent-events/event-reducer.ts`

## Envelope

```ts
interface AgentEventEnvelope {
  seq: number
  sessionId: string
  runId?: string
  type: string
  timestamp: string
  payload: unknown
}
```

## 当前事件类型

| Type | 用途 |
|---|---|
| `connected` | SSE 建连成功，payload 可携带 session snapshot |
| `mode-change` | permission mode 更新事件，携带最新 `permissionMode + modeVersion` |
| `session.state` | session 状态快照 |
| `turn.started` | provider turn 开始 |
| `message.user` | 用户消息 |
| `assistant.delta` | assistant 流式文本片段 |
| `assistant.message` | assistant 完整消息 |
| `reasoning.delta` | thinking/reasoning 片段 |
| `tool.started` | 工具调用开始 |
| `tool.output` | 工具输出 |
| `file_changed` | workspace 文件变更 |
| `approval.requested` | 请求用户批准 |
| `approval.resolved` | 用户已批准或拒绝 |
| `queue_changed` | session 内 active run、queued run 数量或 queue 更新时间变化 |
| `deferred_queue_changed` | deferred queue 状态变化 |
| `status` | model、permission、context、processState 等状态 |
| `error` | 运行期错误事件 |
| `turn.completed` | provider turn 结束 |
| `heartbeat` | SSE 心跳，不进入 transcript |
| `replay_gap` | replay 缺口提示 |
| `browser.takeover` | 新浏览器接管旧浏览器连接 |

## 关键 payload 约束

- `connected.snapshot` 至少应包含：
  - `processState`
  - `defaults.model`
  - `defaults.permissionMode`
  - `modeVersion`
- `mode-change.payload` 至少应包含：
  - `permissionMode`
  - `modeVersion`
  - `processState`
- `approval.resolved.payload.decision` 当前允许值：
  - `approved`
  - `denied`
  - `approve_accept_edits`（通过后切换到 `acceptEdits`）
- `file_changed.payload` 至少应包含：
  - `path`
  - 可选 `changeType`，缺省按 `updated` 处理
  - 可选 `source`：`provider`、`observer`、`git_status`
  - 可选 `gitStatus`：`modified`、`added`、`deleted`、`renamed`、`copied`、`untracked`、`unknown`
- `queue_changed.payload` 至少应包含：
  - `processState`
  - `activeRunId`，没有 active run 时为 `null`
  - `queuedCount`
  - `queuedRunIds`
  - `updatedAt`

## 修改规则

1. 新增事件类型时，先更新 `agent-dialog` 类型，再更新 Web `AGENT_EVENT_TYPES` 和 reducer。
2. payload 字段如果影响 UI 状态，必须在 `event-reducer.ts` 中有明确合并逻辑。
3. provider 私有事件不能直接泄漏到 Web，必须先归一化为上表语义。
4. `seq` 由 `ReplayBuffer` 分配，provider 不直接控制。
5. `heartbeat` 不写入 transcript。

## 相关测试

- `apps/web/src/lib/agent-events/event-types.test.ts`
- `apps/web/src/lib/agent-events/event-reducer.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/agent-dialog/tests/session-subscription.test.ts`

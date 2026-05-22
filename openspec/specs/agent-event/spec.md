# AgentEvent 规格

## Purpose

描述 `agent-dialog` 向 Web 输出运行期状态时使用的统一事件信封、事件类型、事件载荷、重放和 transcript 边界。

## 当前事实来源

- 生产端类型：`apps/agent-dialog/src/events/agent-event.ts`
- Web 端类型：`apps/web/src/lib/agent-events/event-types.ts`
- Web 状态合并：`apps/web/src/lib/agent-events/event-reducer.ts`
- Replay buffer：`apps/agent-dialog/src/sessions/replay-buffer.ts`
- Transcript store：`apps/agent-dialog/src/sessions/chunked-transcript-store.ts`

## Requirements

### Requirement: 统一事件信封
系统 MUST 让 Web 只消费统一的 `AgentEventEnvelope`，不得直接依赖 Codex、Claude 或 fake provider 的私有事件结构。

#### Scenario: provider 输出私有事件
- **WHEN** provider 产生 SDK、CLI 或 app-server 私有事件
- **THEN** provider adapter MUST 先归一化为 `AgentEvent`
- **AND** Web reducer MUST 只基于统一事件类型更新 UI 运行期状态

### Requirement: 重放层分配 seq
系统 MUST 由重放层分配递增 `seq`，provider 不得直接控制 `seq`。

#### Scenario: provider 产出新事件
- **WHEN** provider adapter 产出 `Omit<AgentEventEnvelope, "seq">`
- **THEN** `DialogProcess` MUST 为事件分配 `seq`
- **AND** 事件 MUST 写入重放缓冲后再广播给 SSE 订阅方

### Requirement: 影响 UI 的事件载荷必须有 reducer 逻辑
系统 MUST 为所有影响 Web 展示、连接态、运行态、消息、approval、queue 或文件变化的 payload 字段提供明确 reducer 合并逻辑。

#### Scenario: 新事件载荷字段影响 UI
- **WHEN** 新增事件载荷字段需要影响 Web 状态
- **THEN** 实现 MUST 更新 `apps/web/src/lib/agent-events/event-reducer.ts`
- **AND** reducer 测试 MUST 覆盖对应合并行为

### Requirement: 心跳事件不写入 transcript
系统 MUST 将 `heartbeat` 作为 SSE 保活事件处理，不得写入 transcript 历史。

#### Scenario: SSE 发送 heartbeat
- **WHEN** `agent-dialog` 发送 `heartbeat`
- **THEN** Web MAY 用它判断连接存活
- **AND** transcript store MUST NOT 持久化该事件

### Requirement: 事件类型集合稳定
系统 MUST 维护稳定的 AgentEvent type 集合，并在新增类型时同步生产端、消费端、测试和 spec。

#### Scenario: 新增事件类型
- **WHEN** 新增 AgentEvent type
- **THEN** `apps/agent-dialog/src/events/agent-event.ts` MUST 先更新
- **AND** Web `AGENT_EVENT_TYPES`、reducer 和相关测试 MUST 在发布前更新

## 事件信封

```ts
interface AgentEventEnvelope {
  seq: number
  sessionId: string
  runId?: string
  type: AgentEventType
  timestamp: string
  payload: unknown
}
```

## 当前事件类型

| 类型 | 用途 |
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

## 事件载荷约束

- `connected.snapshot` 至少应包含 `processState`、`defaults.model`、`defaults.permissionMode`、`modeVersion`。
- `mode-change.payload` 至少应包含 `permissionMode`、`modeVersion`、`processState`。
- `approval.resolved.payload.decision` 当前允许值：`approved`、`denied`、`approve_accept_edits`。
- `file_changed.payload` 至少应包含 `path`；可选 `changeType`、`source`、`gitStatus`、`sizeBytes`、`modifiedAt`。
- `queue_changed.payload` 至少应包含 `processState`、`activeRunId`、`queuedCount`、`queuedRunIds`、`updatedAt`。
- `status.payload` 可以携带 `model`、`availableModels`、`availableModelOptions`、`context`、`permissionMode`、`modeVersion`、`slashCommands`、`processState`。

## 修改规则

1. 新增事件类型时，先更新 `apps/agent-dialog/src/events/agent-event.ts`，再更新 Web `AGENT_EVENT_TYPES` 和 reducer。
2. 事件载荷字段如果影响 UI 状态，必须在 `event-reducer.ts` 中有明确合并逻辑。
3. provider 私有事件不能直接泄漏到 Web，必须先归一化为本规格中的稳定语义。
4. `seq` 由 replay 层分配，provider 不直接控制。
5. `heartbeat` 不写入 transcript。

## 相关测试

- `apps/web/src/lib/agent-events/event-types.test.ts`
- `apps/web/src/lib/agent-events/event-reducer.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/agent-dialog/tests/session-subscription.test.ts`
- `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`

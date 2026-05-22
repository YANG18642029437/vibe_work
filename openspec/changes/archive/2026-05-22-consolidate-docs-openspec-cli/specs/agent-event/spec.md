## ADDED Requirements

### Requirement: Unified AgentEvent envelope
系统 MUST 让 Web 只消费统一的 `AgentEventEnvelope`，不得直接依赖 Codex、Claude 或 fake provider 的私有事件结构。

#### Scenario: Provider emits private events
- **WHEN** provider 产生 SDK、CLI 或 app-server 私有事件
- **THEN** provider adapter MUST 先归一化为 `AgentEvent`
- **AND** Web reducer MUST 只基于统一事件类型更新 UI runtime state

### Requirement: Replay assigns sequence numbers
系统 MUST 由 replay 层分配递增 `seq`，provider 不得直接控制 `seq`。

#### Scenario: Provider yields an event
- **WHEN** provider adapter yield `Omit<AgentEventEnvelope, "seq">`
- **THEN** `DialogProcess` MUST 为事件分配 `seq`
- **AND** 事件 MUST 写入 replay buffer 后再广播给 SSE subscriber

### Requirement: UI-impacting payloads have reducer logic
系统 MUST 为所有影响 Web 展示、连接态、运行态、消息、approval、queue 或文件变化的 payload 字段提供明确 reducer 合并逻辑。

#### Scenario: New payload field affects UI
- **WHEN** 新增 payload 字段需要影响 Web 状态
- **THEN** implementation MUST update `apps/web/src/lib/agent-events/event-reducer.ts`
- **AND** reducer tests MUST cover the merge behavior

### Requirement: Heartbeat is not persisted to transcript
系统 MUST 将 `heartbeat` 作为 SSE 保活事件处理，不得写入 transcript 历史。

#### Scenario: SSE sends heartbeat
- **WHEN** `agent-dialog` 发送 `heartbeat`
- **THEN** Web MAY use it for connection liveness
- **AND** transcript store MUST NOT persist the event

### Requirement: Stable event type set
系统 MUST 维护稳定的 AgentEvent type 集合，并在新增类型时同步生产端、消费端、测试和 spec。

#### Scenario: New event type is added
- **WHEN** 新增 AgentEvent type
- **THEN** `apps/agent-dialog/src/events/agent-event.ts` MUST be updated first
- **AND** Web `AGENT_EVENT_TYPES`、reducer 和相关测试 MUST be updated before release

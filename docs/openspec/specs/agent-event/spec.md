# AgentEvent Spec

## 作用

`AgentEvent` 是 `agent-dialog` 向 Web 输出运行期状态的统一事件 envelope。它把 Codex、Claude 和 fake provider 的私有输出归一化，供 Web reducer 合并成 UI 状态。

该规格记录 `AgentEvent` 当前稳定契约。新增事件类型、修改 payload 或改变 transcript / SSE 行为时，必须同步生产端类型、Web 消费端、测试和本规格。

## 当前事实来源

- 生产端类型：`apps/agent-dialog/src/events/agent-event.ts`
- Web 端类型：`apps/web/src/lib/agent-events/event-types.ts`
- Web 状态合并：`apps/web/src/lib/agent-events/event-reducer.ts`
- Session routes：`apps/agent-dialog/src/routes/session-routes.ts`
- SSE 与 replay：`apps/agent-dialog/src/sessions/dialog-process.ts`

## 需求

### 需求：事件 envelope 统一 Web 运行期状态

系统必须让 Web 只消费统一的 `AgentEventEnvelope`，不得直接依赖 Codex、Claude 或 fake provider 的私有事件结构。

#### 场景：Provider 输出私有事件

- 当 provider 产生私有 SDK、CLI 或 app-server 事件
- 则 provider adapter 必须先归一化为 `AgentEvent`
- 并且 Web reducer 只能基于统一事件类型更新 UI runtime state。

### 需求：`seq` 由 replay 层分配

系统必须由 `ReplayBuffer` / `DialogProcess` 分配递增 `seq`，provider 不得直接控制 `seq`。

#### 场景：Provider yield 新事件

- 当 provider adapter yield `Omit<AgentEventEnvelope, "seq">`
- 则 `DialogProcess` 必须为事件分配 `seq`
- 并且写入 replay buffer 后再广播给 SSE subscriber。

### 需求：影响 UI 状态的 payload 必须有 reducer 合并逻辑

系统必须为所有会影响 Web 展示、连接态、运行态、消息、approval、queue 或文件变化的 payload 字段提供明确 reducer 合并逻辑。

#### 场景：新增事件字段影响 UI

- 当新增 payload 字段需要影响 Web 状态
- 则必须同步更新 `event-reducer.ts`
- 并且补充或更新 reducer 测试。

### 需求：Provider 私有字段不得泄漏到 Web 契约

系统必须在 provider adapter 内完成语义映射，只把 Web 需要的稳定字段放入 `AgentEvent`。

#### 场景：Codex 或 Claude SDK 新增原始字段

- 当上游 provider 增加原始事件字段
- 则实现必须判断是否需要进入稳定 `AgentEvent`
- 并且不得把未归一化的 provider 原始对象直接放进 Web 可见 payload。

### 需求：`heartbeat` 不写入 transcript

系统必须把 `heartbeat` 作为 SSE 保活事件处理，不得写入 transcript 历史。

#### 场景：SSE 连接保持活跃

- 当 `agent-dialog` 发送 `heartbeat`
- 则 Web 可以用它维持连接状态
- 并且 transcript store 不得持久化该事件。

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

## 关键 Payload 约束

### `connected.snapshot`

至少应包含：

- `processState`
- `defaults.model`
- `defaults.permissionMode`
- `modeVersion`

### `mode-change.payload`

至少应包含：

- `permissionMode`
- `modeVersion`
- `processState`

### `approval.resolved.payload`

`decision` 当前允许值：

- `approved`
- `denied`
- `approve_accept_edits`：通过后切换到 `acceptEdits`

### `file_changed.payload`

至少应包含：

- `path`
- 可选 `changeType`，缺省按 `updated` 处理
- 可选 `source`：`provider`、`observer`、`git_status`
- 可选 `gitStatus`：`modified`、`added`、`deleted`、`renamed`、`copied`、`untracked`、`unknown`

### `queue_changed.payload`

至少应包含：

- `processState`
- `activeRunId`，没有 active run 时为 `null`
- `queuedCount`
- `queuedRunIds`
- `updatedAt`

## 修改规则

1. 新增事件类型时，先更新 `apps/agent-dialog/src/events/agent-event.ts`，再更新 Web `AGENT_EVENT_TYPES` 和 reducer。
2. payload 字段如果影响 UI 状态，必须在 `apps/web/src/lib/agent-events/event-reducer.ts` 中有明确合并逻辑。
3. provider 私有事件不能直接泄漏到 Web，必须先归一化为本规格中的稳定语义。
4. `seq` 由 replay 层分配，provider 不直接控制。
5. `heartbeat` 不写入 transcript。
6. 修改 approval、file change、queue、status 或 mode 语义时，必须同步相关 route/provider/reducer 测试。

## 相关测试

- `apps/web/src/lib/agent-events/event-types.test.ts`
- `apps/web/src/lib/agent-events/event-reducer.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/agent-dialog/tests/session-subscription.test.ts`
- `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`

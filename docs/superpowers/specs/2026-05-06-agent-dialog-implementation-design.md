# Agent Dialog 具体实现设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 背景

`apps/agent-dialog` 是运行在 OpenSandbox sandbox 容器内的 Agent 会话服务。它不负责容器生命周期，也不保存 Java 侧业务账本；它只负责在容器内持有 Codex/Claude 会话进程，把用户消息交给 provider，并把 provider 输出转成稳定事件流给 `apps/control-plane`。

本设计参考本地 yepanywhere 学习材料：

```text
/Users/yangyongxiang/Desktop/code/github/yepanywhere/study_example
```

重点参考：

- `README.md`：S1/S2/S3 学习阶段和验证命令。
- `learning-plan.md`：最小生命体、核心数据结构和源码映射。
- `notes.md`：一条消息从前端到 Supervisor、Process、provider、实时流的理解。
- `src/s1_minimal_session.mjs`：pending / deferred / messages 的最小闭环。
- `src/s2_supervisor_session.mjs`：server-owned session，前端只持有 sessionId。
- `src/s3_process_provider_queue.mjs`：Process / Provider / MessageQueue 的最小拆分。

本文档把这些学习结论转化为 `agent-dialog` 的具体实现设计。

## 设计结论

### 一句话

`agent-dialog` 的本质是：

> control-plane 只是远程操作台，agent-dialog 才是容器内真正持有 Codex/Claude 会话进程的人。

它接收 control-plane 转发来的用户消息，通过 `SessionSupervisor` 找到对应 `DialogProcess`，`DialogProcess` 把消息 push 到 `MessageQueue`，provider 从队列读取消息并产出事件，`DialogProcess` 将事件归一化、缓存、广播给 SSE 订阅者。

### 从 yepanywhere 学习材料转化

| study_example 概念 | 学习材料里的含义 | agent-dialog 设计落点 |
|---|---|---|
| S1 `MinimalSession` | pending、deferred、messages 的最小闭环 | `DialogProcess` 内部状态与消息排队规则 |
| S2 `MinimalSupervisor` | `sessionId -> Process` 映射 | `SessionSupervisor` |
| S3 `MinimalMessageQueue` | push 和 provider 读取可以不同步 | `MessageQueue` |
| S3 `FakeProvider` | provider 从 queue 读取输入并产出 user/assistant | `ProviderAdapter` contract |
| S3 `MinimalProcess` | 持有 queue/iterator，处理 pending/deferred/idle | `DialogProcess` |
| trace 脚本 | 先看状态变化，再写测试固化 | agent-dialog 必须提供 snapshot/debug 测试入口 |

## 非目标

第一版不实现：

- yepanywhere remote relay。
- E2E 加密配对。
- 移动端 push notification。
- 文件上传和相册能力。
- Android/device bridge。
- 完整 session index cache。
- server-side markdown rendering。
- Gemini 或更多 provider。
- 多用户权限系统。

## 目录结构

```text
apps/agent-dialog/
  package.json
  tsconfig.json
  src/
    index.ts
    server.ts
    config.ts
    routes/
      health-routes.ts
      session-routes.ts
    sessions/
      session-supervisor.ts
      dialog-process.ts
      message-queue.ts
      replay-buffer.ts
      event-bus.ts
      session-store.ts
    providers/
      provider-registry.ts
      provider-adapter.ts
      codex-provider.ts
      claude-provider.ts
      fake-provider.ts
      process-runner.ts
    events/
      agent-event.ts
      event-normalizer.ts
      sse-writer.ts
    security/
      auth.ts
      secret-masker.ts
    diagnostics/
      snapshots.ts
  tests/
    sessions/
    providers/
    routes/
```

## 核心模块

### `SessionSupervisor`

职责：

- 保存 `agentDialogSessionId -> DialogProcess` 映射。
- 创建新 session。
- 恢复已有 session。
- 根据 sessionId 查找 process。
- 清理 terminated/expired process。
- 提供 snapshot 给测试和诊断。

接口：

```ts
interface SessionSupervisor {
  createSession(input: CreateSessionInput): Promise<SessionView>;
  getSession(sessionId: string): SessionView;
  requireProcess(sessionId: string): DialogProcess;
  terminateSession(sessionId: string): Promise<void>;
  snapshot(): SupervisorSnapshot;
}
```

设计要求：

- `requireProcess` 找不到 session 必须抛 `SESSION_NOT_FOUND`。
- sessionId 由 `agent-dialog` 生成或接受 control-plane 指定的外部 ID，但必须在响应里返回最终 ID。
- Supervisor 不直接处理 provider 事件，只登记和定位 Process。

### `DialogProcess`

职责：

- 持有一个 provider session。
- 管理 `processState`。
- 接收用户消息。
- 维护 pending / deferred 状态。
- 消费 provider iterator。
- 将 provider 原始输出转成 `AgentEvent`。
- 写入 replay buffer。
- 通过 event bus 广播。
- 处理中断和批准。

状态：

```text
idle
in_turn
waiting_approval
interrupting
failed
terminated
```

核心规则：

- `queueMessage` 不直接调用 Codex/Claude，它只把消息 push 到 `MessageQueue`。
- provider 通过 async iterator / callback 产出事件。
- 当前处于 `in_turn` 或 `waiting_approval` 时，新消息默认进入 `deferredMessages`。
- 当前 turn complete 后，Process 自动取出 deferred 队头进入下一轮。
- pending 消息通过 `clientMessageId` 或 `tempId` 与 provider 回传 user event 配对。

接口：

```ts
interface DialogProcess {
  queueMessage(input: QueueMessageInput): Promise<QueuedMessageView>;
  deferMessage(input: QueueMessageInput): Promise<QueuedMessageView>;
  interrupt(input: InterruptInput): Promise<void>;
  resolveApproval(input: ApprovalDecisionInput): Promise<void>;
  subscribe(options: SubscribeOptions): AsyncIterable<AgentEventEnvelope>;
  getTranscript(): Promise<TranscriptView>;
  snapshot(): DialogProcessSnapshot;
}
```

### `MessageQueue`

职责：

- 解耦“用户什么时候发消息”和“provider 什么时候读取消息”。
- 支持 provider 先等待、用户后 push。
- 支持用户先 push、provider 后读取。
- 保证 FIFO。
- 支持 close/abort，避免 session 终止后 generator 永久等待。

接口：

```ts
interface MessageQueue<T> {
  push(message: T): number;
  generator(signal?: AbortSignal): AsyncGenerator<T>;
  close(reason?: string): void;
  snapshot(): MessageQueueSnapshot<T>;
}
```

实现要求：

- 如果存在等待中的 resolver，`push` 直接唤醒 provider，返回 depth `0`。
- 如果没有读取方，消息进入队列。
- `close` 后再次 push 返回错误 `QUEUE_CLOSED`。
- `snapshot` 至少返回 `depth`、`isWaiting`、`queuedMessages`。

### `ProviderAdapter`

职责：

- 屏蔽 Codex/Claude 的协议差异。
- 启动或恢复 provider 会话。
- 暴露输入 queue 和输出 iterator。
- 支持 interrupt 和 approval。

接口：

```ts
interface ProviderAdapter {
  readonly name: "codex" | "claude" | "fake";

  startSession(input: ProviderStartInput): Promise<ProviderSession>;
}

interface ProviderSession {
  providerSessionId?: string;
  externalSessionId?: string;
  queue: MessageQueue<ProviderUserMessage>;
  events: AsyncIterable<ProviderEvent>;
  interrupt(input: InterruptInput): Promise<void>;
  resolveApproval(input: ApprovalDecisionInput): Promise<void>;
  getTranscript(): Promise<TranscriptView>;
}
```

第一版 provider：

- `FakeProvider`：必须先实现，用于 contract test 和 control-plane 联调。
- `CodexProvider`：支持 `codex_exec`，为 `codex_app_server` 留接口。
- `ClaudeProvider`：使用 `@anthropic-ai/claude-agent-sdk`，支持 streaming 和 interrupt。

### `ReplayBuffer`

职责：

- 保存短时事件，供 SSE 断线重连 replay。
- 按递增 `seq` 查找。
- 控制内存上限。

接口：

```ts
interface ReplayBuffer {
  append(event: AgentEvent): AgentEventEnvelope;
  replayAfter(seq?: number): AgentEventEnvelope[];
  latestSeq(): number;
  clear(): void;
}
```

要求：

- SSE `id` 必须使用 `seq`。
- control-plane 传入 `Last-Event-ID` 时，agent-dialog 从 `seq + 1` 开始 replay。
- replay 后再进入 live subscription，避免漏事件。

### `EventBus`

职责：

- 管理 session 内的 live subscriber。
- 广播 `AgentEventEnvelope`。
- 处理 subscriber 断开。

要求：

- 每个 subscriber 有独立队列，慢消费者不能阻塞 provider 主循环。
- subscriber 断开后必须释放资源。
- heartbeat 由 SSE 层或 Process 定时发出。

## HTTP API

这些 API 仅供 `apps/control-plane` 调用，必须支持 `AGENT_DIALOG_TOKEN`。

### Health

```text
GET /healthz
```

返回：

```json
{
  "status": "ok",
  "service": "agent-dialog"
}
```

### 创建 session

```text
POST /v1/sessions
```

请求：

```json
{
  "projectId": "project_123",
  "agentSessionId": "agent_session_123",
  "provider": "codex",
  "runnerMode": "codex_exec",
  "workspacePath": "/workspace/projects/project_123",
  "externalSessionId": null
}
```

响应：

```json
{
  "agentDialogSessionId": "adlg_123",
  "projectId": "project_123",
  "agentSessionId": "agent_session_123",
  "provider": "codex",
  "runnerMode": "codex_exec",
  "processState": "idle",
  "externalSessionId": null
}
```

### 发送消息

```text
POST /v1/sessions/{agentDialogSessionId}/messages
```

请求：

```json
{
  "messageId": "msg_client_123",
  "text": "帮我创建一个 todo app",
  "deferred": false,
  "attachments": []
}
```

响应：

```json
{
  "accepted": true,
  "runId": "run_123",
  "queuedAs": "current"
}
```

如果 process 正忙且 `deferred=true`：

```json
{
  "accepted": true,
  "runId": "run_queued_123",
  "queuedAs": "deferred"
}
```

如果 process 正忙且 `deferred=false`，第一版返回 `SESSION_BUSY`，由 control-plane 或 Web 决定是否重发为 deferred。

### SSE

```text
GET /v1/sessions/{agentDialogSessionId}/events/stream
```

行为：

- 读取 `Last-Event-ID`。
- 先发送 `connected`。
- replay buffer 中缺失的事件。
- 再订阅 live event bus。
- 每 30 秒发 heartbeat。

### 中断

```text
POST /v1/sessions/{agentDialogSessionId}/interrupt
```

行为：

- 将 process 状态改为 `interrupting`。
- 调用 provider `interrupt`。
- 发送 `status` 或 `error` 事件。

### 批准

```text
POST /v1/sessions/{agentDialogSessionId}/approvals/{approvalId}
```

请求：

```json
{
  "decision": "approved",
  "comment": "allow this command"
}
```

行为：

- 校验当前 process 是否处于 `waiting_approval`。
- 找到 pending approval。
- 调用 provider `resolveApproval`。
- 发送 approval resolved 状态事件。

### Transcript

```text
GET /v1/sessions/{agentDialogSessionId}/transcript
```

第一版返回 provider 原生 transcript 的摘要和位置，不要求完整解析所有 provider 历史。

## AgentEvent 协议

事件 envelope：

```ts
interface AgentEventEnvelope {
  seq: number;
  sessionId: string;
  runId?: string;
  type: AgentEventType;
  timestamp: string;
  payload: unknown;
}
```

事件类型：

```text
connected
session_started
run_started
user_message
assistant_delta
assistant_message
reasoning
tool_started
tool_output
file_changed
approval_requested
approval_resolved
status
error
complete
heartbeat
```

工具事件要求：

- `tool_started` 和 `tool_output` 必须共享 `toolCallId`。
- `tool_output` 必须包含 `status`：`success` / `failed` / `aborted`。
- 文件变更必须包含 `path` 和 `changeType`。
- 所有事件进入 replay buffer 前必须脱敏。

## 主流程

### 创建 session

```text
control-plane
  -> POST /v1/sessions
  -> SessionSupervisor.createSession
  -> ProviderRegistry.resolve(provider)
  -> ProviderAdapter.startSession
  -> new DialogProcess(providerSession)
  -> supervisor register
  -> 返回 agentDialogSessionId
```

### 普通消息

```text
control-plane
  -> POST /v1/sessions/{id}/messages
  -> SessionSupervisor.requireProcess
  -> DialogProcess.queueMessage
     -> pendingMessages append
     -> MessageQueue.push
     -> drain provider iterator
  -> provider 从 queue.generator() 读取消息
  -> provider 产出 ProviderEvent
  -> DialogProcess normalize
  -> ReplayBuffer append
  -> EventBus broadcast
  -> control-plane SSE proxy
```

### deferred 消息

```text
DialogProcess in_turn
  -> /messages deferred=true
  -> deferredMessages append
  -> 当前 provider run complete
  -> shift deferredMessages
  -> MessageQueue.push(next)
  -> 进入下一轮
```

### 断线重连

```text
control-plane SSE reconnect
  -> agent-dialog /events/stream Last-Event-ID=N
  -> replayBuffer.replayAfter(N)
  -> eventBus subscribe live
```

## CodexProvider 设计

第一版支持 `codex_exec`：

- 使用 `child_process.spawn` 启动 Codex CLI。
- cwd 固定为 `workspacePath`。
- 输入来自 `MessageQueue`。
- 解析 Codex 结构化输出为 `ProviderEvent`。
- 完成后提取 `externalSessionId`，用于 resume。

接口保留 `codex_app_server`：

- 后续使用 JSON-RPC `thread/start`、`thread/resume`、`turn/start`。
- provider event normalizer 不暴露 Codex 原始事件给上层。

## ClaudeProvider 设计

第一版使用 `@anthropic-ai/claude-agent-sdk`：

- `query({ prompt: queue.generator(), options })`。
- cwd 固定为 `workspacePath`。
- 支持 `resume`。
- 支持 partial messages。
- 支持 `AbortController` interrupt。
- 支持工具 approval callback。

Claude SDK message 必须转为 `ProviderEvent`，再由 `EventNormalizer` 转为 `AgentEvent`。

## 安全与脱敏

- `AGENT_DIALOG_TOKEN` 用于 control-plane 到 agent-dialog 的内部 API 鉴权。
- provider key 只从环境变量读取。
- 日志和事件必须脱敏：
  - `OPENAI_API_KEY`
  - `ANTHROPIC_API_KEY`
  - `AGENT_DIALOG_TOKEN`
  - `OPEN_SANDBOX_API_KEY`
- 任何错误事件不得包含完整环境变量 dump。

## 测试设计

### 单元测试

- `MessageQueueTest`
  - provider 先等待，后续 push 唤醒。
  - push 先发生，provider 后读取。
  - close 后 generator 结束。
- `SessionSupervisorTest`
  - create session 注册 process。
  - require missing session 抛 `SESSION_NOT_FOUND`。
- `DialogProcessTest`
  - queueMessage 产生 pending。
  - provider user event 清理 pending。
  - deferred 消息在 complete 后自动进入下一轮。
  - interrupt 调用 provider。
  - approval 流程状态正确。
- `ReplayBufferTest`
  - seq 递增。
  - replayAfter 返回正确范围。
  - 超出容量时丢弃旧事件。
- `EventNormalizerTest`
  - fake/codex/claude provider event 都转为统一 AgentEvent。

### Contract Test

- `FakeProviderContractTest`
  - 用 fake provider 跑通完整 process。
- `CodexProviderContractTest`
  - 不启动真实 Codex，使用 fake process runner 输出结构化事件。
- `ClaudeProviderContractTest`
  - 不启动真实 Claude，使用 fake SDK iterator。

### Route Test

- `POST /v1/sessions`
- `POST /v1/sessions/{id}/messages`
- `GET /v1/sessions/{id}/events/stream`
- `POST /v1/sessions/{id}/interrupt`
- `POST /v1/sessions/{id}/approvals/{approvalId}`

### Trace 示例

参考 study_example 的 trace 方式，新增：

```text
apps/agent-dialog/examples/message-queue-trace.ts
apps/agent-dialog/examples/dialog-process-trace.ts
```

trace 输出必须展示：

- processState
- pendingMessages
- deferredMessages
- queue.depth
- replay latestSeq

## 验收标准

1. 文档明确引用 `study_example` 对 yepanywhere 的 S0-S3 理解。
2. `agent-dialog` 的核心实现边界包含 Supervisor、Process、MessageQueue、Provider、ReplayBuffer。
3. `MessageQueue` 设计支持 provider 先等待和用户消息后到达。
4. `DialogProcess` 设计支持 pending、deferred、interrupt、approval 和 replay。
5. API 与 `apps/control-plane` 设计中的 `AgentDialogClient` 对齐。
6. 不引入 yepanywhere remote relay、push、移动端和设备控制复杂度。
7. README 登记本文档入口。

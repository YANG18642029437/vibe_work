# Agent Dialog 具体实现设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 背景

`apps/agent-dialog` 是运行在 OpenSandbox sandbox 容器内的 Agent 会话服务。它不负责容器生命周期，也不保存 Java 侧业务账本；它只负责在容器内持有 Codex/Claude 会话进程，把用户消息交给 provider，并把 provider 输出转成稳定事件流给 `apps/control-plane`。

本设计参考本地 yepanywhere 学习材料、长期文档和真实实现：

```text
/Users/yangyongxiang/Desktop/code/github/yepanywhere/study_example
/Users/yangyongxiang/Desktop/code/github/yepanywhere/docs
/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/server/src
```

重点参考：

- `README.md`：S1/S2/S3 学习阶段和验证命令。
- `learning-plan.md`：最小生命体、核心数据结构和源码映射。
- `notes.md`：一条消息从前端到 Supervisor、Process、provider、实时流的理解。
- `src/s1_minimal_session.mjs`：pending / deferred / messages 的最小闭环。
- `src/s2_supervisor_session.mjs`：server-owned session，前端只持有 sessionId。
- `src/s3_process_provider_queue.mjs`：Process / Provider / MessageQueue 的最小拆分。
- `docs/project/project-overview-and-status.md`：server-owned、多 provider、多 session、断线恢复的产品边界。
- `docs/archive/message-data-flow-architecture.md`：SDK 实时流、磁盘 transcript、外部会话更新三条路径的取舍。
- `docs/archive/multi-provider-integration.md`：Claude、Codex、Gemini 的 provider 抽象方式。
- `docs/plans/deferred-message-queue.md`：忙碌中追加消息的 server-side deferred queue。
- `docs/plans/unify-subscription-handlers.md`：订阅时必须先挂 live subscriber，再发 connected/snapshot，避免竞态。
- `docs/research/codex-session-reconnect-model.md`：Codex live stream 与持久 JSONL 缺少稳定同 ID 的合并问题。
- `docs/research/provider-capabilities.md`：不同 provider 的工具透明度、approval、interrupt 和编辑能力差异。
- `packages/server/src/supervisor/Supervisor.ts`：进程池、session 映射、worker queue 和 stale cleanup。
- `packages/server/src/supervisor/Process.ts`：Process 生命周期、状态、deferred queue、replay bucket 和 approval。
- `packages/server/src/sdk/messageQueue.ts`：push 与 async generator 解耦。
- `packages/server/src/subscriptions.ts`：共享订阅核心、heartbeat、connected、replay 和 cleanup。
- `packages/server/src/sdk/providers/types.ts`、`providers/codex.ts`：provider contract 与 Codex app-server 方向。

本文档把这些学习结论转化为 `agent-dialog` 的具体实现设计。

## 设计结论

### 一句话

`agent-dialog` 的本质是：

> control-plane 只是远程操作台，agent-dialog 才是容器内真正持有 Codex/Claude 会话进程的人。

它接收 Web 直接发来的运行期用户消息，通过 `SessionSupervisor` 找到对应 `DialogProcess`，`DialogProcess` 把消息 push 到 `MessageQueue`，provider 从队列读取消息并产出事件，`DialogProcess` 将事件归一化、缓存、广播给 SSE 订阅者。control-plane 只负责创建 session 和检查 readiness。

### yepanywhere 母版迁移策略（2026-05-08 补充）

后续 `agent-dialog` 实现策略统一为：

1. 以 yepanywhere 已有实现为母版，对应能力优先采用同构逻辑，不自行发明新协议。  
2. 迁移时优先保留核心链路：`routes -> supervisor -> process -> message queue -> provider -> subscription`。  
3. 对非目标功能做减法，不做“半实现占位假装完成”。

本项目明确裁剪项：

- 不实现 remote relay / 加密远程通道。
- 不实现移动端 push / 设备桥接。
- 不实现多租户账号与复杂鉴权。
- 不实现完整 session index/cache 与全量生态 provider。

本项目明确保留项（必须对齐 yepanywhere 核心语义）：

- session 复用：同一 session 优先复用已有 process。
- process 持有 `externalSessionId`，provider 通过 resume 继续对话。
- 订阅顺序：`subscribe -> connected -> replay -> live`。
- busy 场景 server-side deferred queue。
- provider 能力差异通过事件/能力矩阵显式暴露，不在 Web 层隐式猜测。

### Codex 执行模式收敛（2026-05-08 补充）

从本次迭代开始，`codex_exec` 在本项目中正式下线，Codex 只保留：

- `provider=codex`
- `runnerMode=codex_app_server`
- 通过 `codex app-server --listen stdio://` 的 JSON-RPC 形态运行

文档中历史出现的 `codex_exec` 描述仅用于回溯先前实验阶段，不再作为当前实现或后续计划。

### Provider 开发调试约束

Codex/Claude provider 的代码调试必须先走本地运行链路，不把 Docker 镜像构建作为日常内循环。

约束：

- 每次修改 `apps/agent-dialog/src/providers/**`、provider normalizer、session/process 事件流时，优先启动本地 `agent-dialog`，调用本机 `codex` 或 `claude` 做调试。
- Codex 本地调试使用本机 `codex app-server --listen stdio://`，Claude 本地调试使用本机 Claude CLI/SDK 能力。
- 本地调试要先确认：provider 能启动、输入会传入正确 `workspacePath`、输出能归一成 `AgentEvent`、SSE 能被 Web 消费。
- 本地 provider 链路确认无误后，才重建 `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile` 镜像。
- Docker / OpenSandbox smoke 只作为集成验收，用来验证镜像内 CLI/SDK 安装、PATH、环境变量、sandbox endpoint 和容器启动脚本；不用于每次 provider 代码改动的快速验证。
- 如果本地 provider 能跑通但 Docker smoke 失败，优先排查镜像依赖、启动脚本、PATH、环境变量和 OpenSandbox endpoint，不回头改 provider 业务逻辑。

推荐调试顺序：

```text
provider contract test
  -> 本地 agent-dialog + 本机 codex/claude
  -> 本地 Web SSE 验证
  -> 重建 sandbox 镜像
  -> OpenSandbox smoke
```

### 从 yepanywhere 学习材料转化

| study_example 概念 | 学习材料里的含义 | agent-dialog 设计落点 |
|---|---|---|
| S1 `MinimalSession` | pending、deferred、messages 的最小闭环 | `DialogProcess` 内部状态与消息排队规则 |
| S2 `MinimalSupervisor` | `sessionId -> Process` 映射 | `SessionSupervisor` |
| S3 `MinimalMessageQueue` | push 和 provider 读取可以不同步 | `MessageQueue` |
| S3 `FakeProvider` | provider 从 queue 读取输入并产出 user/assistant | `ProviderAdapter` contract |
| S3 `MinimalProcess` | 持有 queue/iterator，处理 pending/deferred/idle | `DialogProcess` |
| trace 脚本 | 先看状态变化，再写测试固化 | agent-dialog 必须提供 snapshot/debug 测试入口 |

### 从 yepanywhere docs 与源码转化

| yepanywhere 资料 | 关键结论 | agent-dialog 设计落点 |
|---|---|---|
| `project-overview-and-status.md` | server-owned session 允许浏览器/客户端断开后继续运行 | `agent-dialog` 在 sandbox 内持有 provider 进程，control-plane 只保存会话句柄 |
| `message-data-flow-architecture.md` | 实时流和持久 transcript 可能来自不同通道，不能简单首到为准 | `ProviderEvent` 进入 `EventNormalizer` 后保留 `source`、`providerEventId`、`externalSessionId` |
| `deferred-message-queue.md` | agent 忙碌时的后续消息应保存在 server process，而不是前端临时态 | `DialogProcess.deferredMessages` 作为一等状态，并通过 `deferred_queue_changed` 事件同步 |
| `unify-subscription-handlers.md` | 先订阅 live，再发送 connected 和 replay，才能避免订阅窗口丢事件 | `SseWriter` 必须使用 subscribe-first-snapshot-after 的顺序 |
| `codex-session-reconnect-model.md` | Codex live 与 JSONL 没有稳定统一 UUID，需要最终收敛策略 | 第一版不做复杂 UI 合并，但事件协议预留 `correlationKey` 和 `durability` |
| `provider-capabilities.md` | 不同 provider 在 approval、透明编辑、interrupt 上能力不同 | `ProviderCapabilities` 显式返回能力矩阵，control-plane/Web 基于能力降级 |
| `Supervisor.ts` | Supervisor 不处理 provider 协议，只管理 process 生命周期和 session 映射 | `SessionSupervisor` 只做创建、查找、恢复、清理和 snapshot |
| `Process.ts` | Process 是生命周期中心，负责状态、approval、deferred、replay 和事件广播 | `DialogProcess` 作为 agent-dialog 核心聚合根 |
| `messageQueue.ts` | queue 与 async generator 是 provider 输入解耦的最小机制 | `MessageQueue` 支持等待、push、close、depth 和 snapshot |
| `subscriptions.ts` | 订阅逻辑要统一抽象，避免 SSE/WS/relay 多套路径漂移 | 第一版只实现 SSE，但订阅核心仍独立为 `SessionSubscription` |

### yepanywhere 会话复用对照（2026-05-08 补充）

用户实测发现：如果每条消息都新建 provider 会话，yepanywhere 的“全部会话”里会出现大量同项目重复会话。对照 yepanywhere 源码后确认，正确模型不是“每条 HTTP 消息启动一次 provider”，而是：

```text
SessionSupervisor
  -> sessionId -> Process 映射
  -> Process 持有 provider iterator / MessageQueue / external session id
  -> 后续消息优先 queue 到已有 Process
  -> 进程不存在或重启时，使用 provider 原生 session id resume
```

yepanywhere 对应实现：

- `packages/server/src/supervisor/Process.ts`：`queueMessage()` 将用户消息推入同一个 `MessageQueue`，并从 SDK `system/init` 消息更新真实 `session_id`。
- `packages/server/src/supervisor/Supervisor.ts`：`resumeSession()` 先查 `sessionToProcess`，已有活跃 process 时直接 `queueMessage()`；只有没有活跃 process 时才启动 provider resume。
- `packages/server/src/sdk/providers/claude.ts`：Claude SDK 使用 `query({ prompt: queue.generator(), options: { resume } })`。
- `packages/server/src/sdk/providers/codex.ts`：Codex app-server 使用 `thread/start` / `thread/resume`。
- `packages/server/src/sdk/providers/codex-oss.ts`：Codex CLI 路径在后续轮次使用 `codex exec resume <session_id> <prompt>`。

本项目第一版落地：

- `DialogProcess` 保存 provider 返回的 `externalSessionId`，`snapshot()` 对外返回该值。
- `DialogProcess` 后续调用 provider 时传入当前 `externalSessionId`，并串行执行 provider turn，避免短时间连续消息并发创建多个 provider 会话。
- `CodexAppServerProvider` 从 `thread/start` / `thread/resume` / 事件流中提取 `threadId` 作为 `externalSessionId`，后续消息传给 runner。
- `ClaudeProvider` 将 `externalSessionId` 传入 SDK `options.resume`。

本阶段仍不是 yepanywhere 的完整长期 iterator 模型：Claude 仍是单 turn `query()`。但从用户视角已经避免“每条消息创建一个新的 provider 会话”，并为后续升级到 queue generator 保留接口。

### yepanywhere 消息从 Web 发起到返回的完整链路（2026-05-08 补充）

这部分用于回答“为什么 yepanywhere 不会每条消息都新建会话，以及消息如何回到前端”。

#### 1. 前端发送入口（Web -> API）

- `packages/client/src/components/MessageInput.tsx`
  - `handleSubmit()` 调 `onSend(message)`。
- `packages/client/src/pages/SessionPage.tsx`
  - `handleSend()`：
    - 当前会话无 owner 时：`resumeSession(...)`（恢复并发送首条）。
    - 当前已有活跃 owner 时：`queueMessage(...)`（给现有 process 入队）。
    - 如果 `queueMessage` 返回无活跃 process，会 fallback 到 `resumeSession(...)`。
- `packages/client/src/api/client.ts`
  - `resumeSession` -> `POST /projects/:projectId/sessions/:sessionId/resume`
  - `queueMessage` -> `POST /sessions/:sessionId/messages`

#### 2. 服务端入口与会话调度（API -> Supervisor）

- `packages/server/src/routes/sessions.ts`
  - `POST /projects/:projectId/sessions/:sessionId/resume`
  - `POST /sessions/:sessionId/messages`
- `packages/server/src/supervisor/Supervisor.ts`
  - `resumeSession()` 先查 `sessionToProcess`。
  - 如果已有活跃 process：直接 `existingProcess.queueMessage(...)`，不会新建 provider 会话。
  - 如果没有活跃 process：才调用 provider resume 路径。
  - `queueMessageToSession()` 负责向现有 process 入队，必要时按策略重启 process。

#### 3. Process 内部执行（Supervisor -> Process -> Provider）

- `packages/server/src/supervisor/Process.ts`
  - `queueMessage()`：
    - 先发 optimistic user 事件到订阅端。
    - 再把消息 push 到 `MessageQueue`。
  - `processMessages()`：
    - 持续消费 provider iterator。
    - 从 provider `system/init` 抽取并更新真实 `session_id`（后续 resume 依赖它）。
  - `transitionToIdle()`：
    - 当前 turn 结束后，优先处理 deferred queue。
- `packages/server/src/sdk/messageQueue.ts`
  - `push()` + `generator()` 解耦“Web 发送时机”和“provider 消费时机”。

#### 4. Provider 执行（Process -> Claude/Codex）

- Claude：
  - `packages/server/src/sdk/providers/claude.ts`
  - 使用 `query({ prompt: queue.generator(), options: { resume } })`。
- Codex app-server：
  - `packages/server/src/sdk/providers/codex.ts`
  - 使用 `thread/start`、`thread/resume`、`turn/start`。
- Codex OSS：
  - `packages/server/src/sdk/providers/codex-oss.ts`
  - 通过 `codex exec` 首轮启动，后续 `codex exec resume`。

#### 5. 回流到前端（Provider -> Subscription -> Web）

- 服务端订阅：
  - `packages/server/src/subscriptions.ts`
  - 顺序：`subscribe` -> `connected` -> `replay` -> `live events`。
- 前端连接：
  - `packages/client/src/hooks/useSession.ts`
  - `packages/client/src/hooks/useSessionStream.ts`
  - 传输层在 `packages/client/src/lib/connection/WebSocketConnection.ts` 与 `RelayProtocol.ts`。
- 前端渲染：
  - `SessionPage` 订阅状态与消息增量，逐步更新 UI（包含 partial/thinking/tool/complete）。

#### 6. 关键结论（对本项目实现的直接约束）

- 正确实现不是“每个 HTTP 请求建一个 provider 会话”，而是“每个 session 绑定一个 server-owned process，消息持续入队”。
- `externalSessionId` 必须由 process 维护，resume 必须走 provider 原生 session id。
- 断网重连依赖 replay + live 组合，不能只靠一次性 HTTP 返回。
- busy 场景应优先 deferred queue，而不是让前端自己缓存待发消息。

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
      session-subscription.ts
      session-store.ts
    providers/
      provider-registry.ts
      provider-adapter.ts
      codex-app-server-provider.ts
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
- 定期清理 terminated/failed 且超过保留窗口的 process。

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
- Supervisor 不暴露 provider 原始状态给 HTTP 层；HTTP 层只能读取 `SessionView`。
- 第一版不实现全局 worker queue，但保留 `maxActiveSessions` 和 `SESSION_CAPACITY_FULL` 错误码，后续可接入容器内并发上限。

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

状态含义：

| 状态 | 含义 | 可接受动作 |
|---|---|---|
| `idle` | provider session 已启动，当前没有 turn 在运行 | `queueMessage`、`interrupt` 返回 no-op |
| `in_turn` | provider 正在消费当前消息并输出事件 | `deferMessage`、`interrupt` |
| `waiting_approval` | provider 等待命令/文件/工具批准 | `resolveApproval`、`deferMessage`、`interrupt` |
| `interrupting` | 已请求中断，等待 provider 确认或退出 | `deferMessage` |
| `failed` | provider 或 normalizer 出错，process 不再接收消息 | 只允许 `getTranscript`、`terminate` |
| `terminated` | session 主动销毁或 provider 退出 | 只允许 `getTranscript` |

核心规则：

- `queueMessage` 不直接调用 Codex/Claude，它只把消息 push 到 `MessageQueue`。
- provider 通过 async iterator / callback 产出事件。
- 当前处于 `in_turn` 或 `waiting_approval` 时，新消息默认进入 `deferredMessages`。
- 当前 turn complete 后，Process 自动取出 deferred 队头进入下一轮。
- pending 消息通过 `clientMessageId` 或 `tempId` 与 provider 回传 user event 配对。
- provider 输出必须先进入 `EventNormalizer`，再进入 replay/event bus；HTTP/SSE 层不理解 provider 私有协议。
- 每个 `DialogProcess` 维护短时 replay buffer 和可选 transcript reader，两者不能互相替代。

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

### `SessionSubscription`

职责：

- 封装 session 的 SSE 订阅流程，避免 route 里散落 replay、heartbeat、cleanup。
- 使用 yepanywhere `subscriptions.ts` 的关键顺序：先注册 live subscriber，再采集 snapshot/connected，再 replay。
- 统一输出 `connected`、`message/event replay`、`heartbeat`、`complete`。
- 第一版同一 agent-dialog session 只允许一个浏览器 SSE subscriber；新浏览器连接会接管并中断旧浏览器连接。

订阅顺序：

```text
1. requireProcess(sessionId)
2. eventBus.subscribe(subscriber)
3. read current process snapshot
4. emit connected(snapshot, latestSeq, deferredMessages, providerCapabilities)
5. replayBuffer.replayAfter(lastSeq)
6. keep live subscriber
7. heartbeat every 30s
8. on close cleanup subscriber and heartbeat timer
```

约束：

- `Last-Event-ID` 只代表 `seq`，不代表 provider 原生消息 ID。
- 如果 `Last-Event-ID` 早于 replay buffer 最小 seq，返回 `replay_gap` 事件，control-plane 必须重新拉 transcript 摘要。
- 慢 subscriber 只能丢自己的连接，不能阻塞 provider 主循环。
- `browserClientId` 由 Web 生成并通过 control-plane session 视图传入浏览器；它不是安全 token，只用于单浏览器接管。
- 当新的 `browserClientId` 订阅同一个 session 时，旧 subscriber 先收到 `browser_takeover` 事件，然后服务端关闭旧 SSE 连接。
- `browser_takeover` 只中断旧浏览器访问，不主动 interrupt provider run。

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
  readonly capabilities: ProviderCapabilities;

  startSession(input: ProviderStartInput): Promise<ProviderSession>;
}

interface ProviderCapabilities {
  streaming: boolean;
  interrupt: boolean;
  toolApproval: boolean;
  fileChangeEvents: "none" | "opaque" | "diff";
  commandEvents: "none" | "summary" | "stream";
  resume: boolean;
  transcript: "none" | "summary" | "jsonl";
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
- `CodexAppServerProvider`：使用 `codex app-server --listen stdio://`。
- `ClaudeProvider`：使用 `@anthropic-ai/claude-agent-sdk`，支持 streaming 和 interrupt。

能力矩阵：

| provider | runnerMode | streaming | interrupt | approval | 文件变更透明度 | transcript |
|---|---|---:|---:|---:|---|---|
| `fake` | `fake` | 是 | 是 | 是 | diff | 内存 |
| `codex` | `codex_app_server` | 是 | 是 | 是，取决于协议事件 | diff/opaque 取决于事件 | jsonl |
| `claude` | `claude_sdk` | 是 | 是 | 是 | diff/tool_result | jsonl |

降级规则：

- provider 不支持 out-of-band approval 时，不产生 `approval_requested`，只透传 provider 的文本/工具事件。
- provider 只能 opaque 编辑时，仍产生 `file_changed`，但 payload 标记 `visibility: "opaque"`，不伪造 diff。
- provider 不支持 graceful interrupt 时，`interrupt` 降级为 abort child process，并在事件中标记 `interruptMode: "abort"`。
- provider 不支持 transcript 时，`GET /transcript` 返回 replay buffer 摘要和 `durability: "memory"`。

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

- 第一版每个 session 只保留一个 active subscriber；实现内部仍可使用独立队列，避免慢消费者阻塞 provider 主循环。
- subscriber 断开后必须释放资源。
- heartbeat 由 SSE 层或 Process 定时发出。

### `EventNormalizer`

职责：

- 把 `ProviderEvent` 归一化成 `AgentEvent`。
- 生成稳定字段：`runId`、`providerEventId`、`toolCallId`、`correlationKey`。
- 为 Codex live/jsonl 不同 ID 空间预留合并线索。

事件来源：

| 字段 | 含义 |
|---|---|
| `source` | `live` / `replay` / `transcript` |
| `durability` | `memory` / `persisted` / `unknown` |
| `providerEventId` | provider 原生事件 ID，没有则为空 |
| `correlationKey` | 用于跨 live/transcript 合并的保守 key，可由 provider、turnId、toolCallId、时间窗口和内容摘要生成 |
| `rawDebug` | 仅测试/诊断模式可返回，默认不进 SSE |

Codex 特殊规则：

- 不假设 live stream 与 JSONL 拥有相同 message UUID。
- `codex_app_server` 后续接入 JSON-RPC 后，必须保留 `threadId`、`turnId`、`itemId`、`callId`。
- 对于语义相同但 ID 不同的事件，优先让持久 transcript 成为最终权威；live 事件用于低延迟显示。

## HTTP API

这些 API 分为内部管理 API 和浏览器 runtime API。

- 内部管理 API 仅供 `apps/control-plane` 调用，必须支持 `AGENT_DIALOG_TOKEN`。
- 浏览器 runtime API 供 Web 直接调用；内部 MVP 阶段暂不设计浏览器 token。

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
  "runnerMode": "codex_app_server",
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
  "runnerMode": "codex_app_server",
  "processState": "idle",
  "externalSessionId": null
}
```

### 发送消息

```text
POST /v1/sessions/{agentDialogSessionId}/messages
```

调用方：Web。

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

调用方：Web EventSource。

行为：

- 读取 `browserClientId` 查询参数或 header。
- 如果该 session 已有不同浏览器 subscriber，先向旧 subscriber 发送 `browser_takeover` 并关闭旧连接。
- 读取 `Last-Event-ID`。
- 先订阅 live event bus。
- 再发送 `connected`，payload 包含当前状态、deferred queue、provider capabilities 和 latestSeq。
- replay buffer 中缺失的事件。
- 再保持 live event bus 输出。
- 每 30 秒发 heartbeat。

### 中断

```text
POST /v1/sessions/{agentDialogSessionId}/interrupt
```

调用方：Web。

行为：

- 将 process 状态改为 `interrupting`。
- 调用 provider `interrupt`。
- 发送 `status` 或 `error` 事件。

### 批准

```text
POST /v1/sessions/{agentDialogSessionId}/approvals/{approvalId}
```

调用方：Web。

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
deferred_queue_changed
status
error
complete
heartbeat
replay_gap
browser_takeover
```

工具事件要求：

- `tool_started` 和 `tool_output` 必须共享 `toolCallId`。
- `tool_output` 必须包含 `status`：`success` / `failed` / `aborted`。
- 文件变更必须包含 `path` 和 `changeType`。
- 所有事件进入 replay buffer 前必须脱敏。
- provider 原始事件只允许在测试或诊断模式通过 `rawDebug` 查看，默认不进入 control-plane。

### 状态与控制面事件扩展

为了支持 Web 侧参考 yepanywhere 的 Agent 控制台体验，`agent-dialog` 需要把 provider 运行态收敛成稳定的控制面 payload，不让 Web 直接理解 Codex/Claude 私有事件。

`status` payload 第一版约定：

```ts
interface AgentStatusPayload {
  processState?: "idle" | "in_turn" | "waiting_approval" | "interrupting" | "failed" | "terminated";
  model?: string;
  availableModels?: string[];
  permissionMode?: string;
  providerCapabilities?: {
    streaming: boolean;
    interrupt: boolean;
    approval: boolean;
    contextUsage: boolean;
    modelSelection: boolean;
    skillSelection: boolean;
  };
  context?: {
    usedTokens?: number;
    totalTokens?: number;
    remainingTokens?: number;
    remainingPercent?: number;
    source: "provider" | "estimated" | "unknown";
  };
}
```

消息请求需要允许 Web 传入可选运行参数：

```ts
interface SendMessageRequest {
  messageId?: string;
  text: string;
  model?: string;
  skills?: string[];
  permissionMode?: string;
  attachments?: unknown[];
}
```

实现约束：

- `model` 和 `skills` 是当前消息或当前 turn 的运行上下文，不改变项目创建时固定的 `provider`。
- provider 不支持指定模型时，agent-dialog 返回 `status` 降级提示或 `error`，不能静默忽略。
- 第一版 `skills` 可以被转成 prompt context；后续再映射到 Codex/Claude 原生 skills。
- token usage 只能来自 provider 真实返回或明确的估算，缺失时必须使用 `source="unknown"`，不能伪造剩余上下文。
- `approval_requested` 必须包含足够的 UI 信息：工具名称、命令或文件路径摘要、风险说明、approvalId。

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
Web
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
  -> Web SSE subscriber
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
Web SSE reconnect
  -> agent-dialog /events/stream Last-Event-ID=N
  -> eventBus subscribe live
  -> emit connected(snapshot)
  -> replayBuffer.replayAfter(N)
  -> continue live
```

重连设计目标：

- 优先保证用户能快速看到当前运行状态。
- replay buffer 能补齐短暂断线。
- replay buffer 不足时通过 `replay_gap` 明确告知 control-plane，转为 transcript 摘要补偿。
- 不把 Codex live 与持久 JSONL 的 ID 关系写死；后续由 Web 消息合并层使用 `correlationKey` 做保守去重。

## CodexProvider 设计

第一版固定 `codex_app_server`：

- 使用 `child_process.spawn` 启动 `codex app-server --listen stdio://`。
- 对应实现文件为 `apps/agent-dialog/src/providers/codex-app-server-provider.ts`。
- `CodexAppServerProvider` 负责 provider contract 与 JSON-RPC 事件归一化。
- `SpawnCodexAppServerRunner` 负责 app-server 进程生命周期、请求/通知收发和回收。
- cwd 固定为 `workspacePath`。
- sandbox mode 默认 `workspace-write`；本地安全 smoke 可通过 `CODEX_SANDBOX_MODE=read-only` 覆盖，避免调试阶段误改宿主机工作区。
- 第一版执行顺序：`initialize -> initialized -> thread/start|thread/resume -> turn/start -> turn/completed`。
- 事件归一输出：`run_started`、`user_message`、`assistant_delta`、`assistant_message`、`complete`、`error`。
- `threadId` 作为 `externalSessionId` 写入 `assistant_message/complete`，由 `DialogProcess` 保存并在后续消息走 resume。
- app-server 发起的 approval/userInput 请求由 provider 统一接收并返回最小可运行响应（后续再接 Web 侧交互确认）。
- app-server 退出、请求失败或非 retryable error 时，`DialogProcess` 进入 `failed` 并输出 `error` 事件；不让子进程异常成为未处理异常。

镜像要求：

- `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile` 基于默认 `code-interpreter:v1.0.2` 安装 `@openai/codex@0.128.0`。
- provider key / Codex auth 只从环境变量或挂载的运行时配置读取，禁止硬编码进仓库。
- 缺少 Codex auth 时，contract test 仍可验证 normalizer；真实 smoke 必须记录“缺少认证”而不是伪造成功。

接口扩展方向：

- 深化 JSON-RPC 事件：补齐 token usage、tool 事件和结构化 reasoning block。
- 接入 Web 侧 approval/interrupt 闭环，替换当前最小自动确认策略。
- 子进程退出策略保持先 `SIGTERM`，超时再 `SIGKILL`，并输出 `complete` 或 `error` 事件。

## ClaudeProvider 设计

第一版使用 `@anthropic-ai/claude-agent-sdk@0.2.132`：

- 本阶段使用 `query({ prompt: input.text, options })` 先跑通单 turn；后续多 turn 再升级为 `query({ prompt: queue.generator(), options })`。
- cwd 固定为 `workspacePath`。
- 支持 `resume`。
- 支持 partial messages。
- 支持 `AbortController` interrupt。
- 支持工具 approval callback。

当前 MVP 实现文件为 `apps/agent-dialog/src/providers/claude-provider.ts`。第一版为了快速形成本地可核验闭环，先使用单 turn `query({ prompt: input.text, options })`，不启动长期 SDK message queue；后续接 interrupt、approval 和多 turn resume 时，再升级为 queue generator。

当前实现约束：

- `query()` options 固定传入 `cwd=workspacePath`。
- `includePartialMessages=true`，将 SDK `stream_event/content_block_delta/text_delta` 转为 `assistant_delta`。
- SDK `assistant` message 转为最终 `assistant_message`。
- SDK `session_id` 转为 `externalSessionId`，写入 `assistant_message/complete` payload，供后续 resume 使用。
- 如果 `DialogProcess` 已保存 `externalSessionId`，则下一次 `query()` 通过 SDK `options.resume` 恢复同一个 Claude 原生 session。
- 默认 `CLAUDE_PERMISSION_MODE=dontAsk`，避免本地 smoke 卡在交互式权限确认；后续 approval 阶段通过 SDK `canUseTool` 映射为 `approval_requested`。
- `@anthropic-ai/claude-agent-sdk` peer dependency 要求 `zod@^4`，`apps/agent-dialog` 使用 `zod@4.4.3`。

Claude SDK message 必须转为统一 `AgentEvent`，不向 Web 直接暴露 SDK 原始事件。

Claude 特殊规则：

- Claude stream 与 JSONL 通常具备更稳定的 message uuid，但本项目仍统一通过 `AgentEventEnvelope.seq` 对外排序。
- 工具 approval 映射为 `approval_requested`，control-plane/Web 返回批准后再调用 provider callback。
- tool_use/tool_result 必须保留 `toolCallId`，否则 Web 无法稳定渲染工具状态。

## Transcript 与恢复

第一版 transcript 不作为完整 UI 渲染权威，只用于断线缺口和诊断。

设计：

- `ReplayBuffer`：短时、低延迟、内存态，负责 SSE reconnect。
- `ProviderTranscriptReader`：从 provider 原生持久化读取摘要，负责 reconnect gap 后补偿。
- `SessionStore`：保存 `agentDialogSessionId`、`provider`、`workspacePath`、`externalSessionId`、`createdAt`、`lastSeenAt`。

恢复策略：

| 场景 | 行为 |
|---|---|
| Web SSE 短断 | `Last-Event-ID` 命中 replay buffer，直接 replay |
| `Last-Event-ID` 太旧 | 发送 `replay_gap`，control-plane 拉 `/transcript` |
| agent-dialog 进程重启 | 第一版不恢复正在运行的 provider，只通过 `externalSessionId` 尝试新 turn resume |
| Codex live/jsonl 重复 | 不在 agent-dialog 内激进去重，保留 `correlationKey` 给上层收敛 |
| Claude resume | 使用 provider external session id，优先恢复原 provider session |

## 与 control-plane 的协作边界

- control-plane 负责项目、任务、账本、sandbox 生命周期和 agent-dialog 内部创建。
- agent-dialog 负责容器内 agent 进程、输入队列、事件流、approval callback 和 transcript 读取。
- control-plane 不直接持有 provider key，不解析 Codex/Claude 私有事件。
- agent-dialog 不调用 OpenSandbox，不创建或销毁容器。
- Web 直接调用 agent-dialog runtime API/SSE；control-plane 不代理 SSE，不改变 `seq` 和 `type`。

## 安全与脱敏

- `AGENT_DIALOG_TOKEN` 用于 control-plane 到 agent-dialog 的内部管理 API 鉴权。
- 内部 MVP 阶段 Web 到 agent-dialog 的 runtime API 暂不做浏览器 token 鉴权。
- agent-dialog 浏览器 API 可先配置开发环境 CORS；正式安全策略后续单独设计。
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
  - Codex 缺少稳定 ID 时生成 `correlationKey`。
  - raw provider event 默认不出现在 SSE payload。
- `SessionSubscriptionTest`
  - subscribe-first-snapshot-after 的顺序不会丢失 state-change。
  - `Last-Event-ID` 命中时 replay 正确。
  - `Last-Event-ID` 早于 buffer 最小 seq 时发送 `replay_gap`。
  - subscriber cleanup 后 heartbeat timer 释放。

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
- providerCapabilities
- latest transcript durability

### 集成验证

第一版完成后至少执行：

```text
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog run trace:dialog-process
```

若接入真实 Codex/Claude，还必须在 summary 中记录：

- provider 二进制或 SDK 版本。
- 使用的 runnerMode。
- 是否执行真实 workspace 写入。
- 是否触发 interrupt、approval、deferred queue。
- 事件流是否完成 `connected -> run_started -> ... -> complete`。

## 验收标准

1. 文档明确引用 `study_example` 对 yepanywhere 的 S0-S3 理解，并补充 yepanywhere docs/source 的映射。
2. `agent-dialog` 的核心实现边界包含 Supervisor、Process、MessageQueue、Provider、ReplayBuffer。
3. `MessageQueue` 设计支持 provider 先等待和用户消息后到达。
4. `DialogProcess` 设计支持 pending、deferred、interrupt、approval 和 replay。
5. API 与 `apps/control-plane` 设计中的 `AgentDialogClient` 对齐。
6. 不引入 yepanywhere remote relay、push、移动端和设备控制复杂度。
7. README 登记本文档入口。
8. SSE 设计采用 subscribe-first-snapshot-after，避免 connected/replay 期间丢 live 事件。
9. Provider 设计包含能力矩阵和 Codex/Claude 降级规则。
10. Transcript/reconnect 设计明确区分 replay buffer、provider transcript 和业务账本。

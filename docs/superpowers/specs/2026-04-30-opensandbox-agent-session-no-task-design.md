# OpenSandbox Agent Session 无 Task 架构设计

更新时间：2026-04-30

## 背景

项目后续主链路将从自研 K8s sandbox + runtime-agent + task 执行流，切换到 OpenSandbox + 容器内 Codex/Claude runner。用户明确要求新设计中删除 task 概念，不需要通过 task 做兼容层。

本设计只记录需求层结论，不进入代码实现计划。

## 核心结论

1. 产品层和新 API 不再出现 task。
2. `runtime-agent` 可进入废弃路线，由 OpenSandbox `execd`、files、command stream 和端口暴露能力接管。
3. `pi-agent` 暂时保留代码和配置，但不进入主链路。
4. control-plane 不保存 `agent_messages` 和 `agent_events`。
5. Codex/Claude 的消息、事件、transcript 以容器内数据为准。
6. control-plane 只保存项目、agent session、sandbox 路由句柄和部署记录等元数据。
7. 容器内新增轻量 `agent-bridge` 服务，参考 `yepanywhere` 的 Provider、Supervisor、Process 和 stream 设计，把 Codex/Claude 数据推流出来。
8. `agent-bridge` 必须同时实现 CodexProvider 和 ClaudeProvider，两者共用同一套 session、replay、approval、SSE event 协议。

## 目标架构

```text
apps/web
  -> apps/control-plane-java
     -> OpenSandbox lifecycle / command / files / ports
        -> sandbox container
           -> execd
           -> agent-bridge
              -> codex CLI / codex app-server / claude runner
           -> /workspace
           -> /workspace/.codex/sessions 或 /workspace/.agent/sessions
     -> PostgreSQL
        -> projects
        -> agent_sessions
        -> deployments
```

## 数据所有权

### control-plane 保存

- 项目元数据。
- agent session 路由元数据。
- OpenSandbox sandbox id、workspace path、状态、过期时间。
- 容器内 `agent-bridge` 的 session id 和暴露端口/访问路径。
- Codex/Claude 外部会话 ID，例如 Codex `session_id` 或 app-server thread id。
- 部署记录和预览/发布地址。

### 容器内保存

- Codex/Claude 原始 transcript。
- 模型流式输出和工具执行细节。
- `agent-bridge` 的轻量 session index、短时 replay buffer 和运行态状态。
- 生成或修改的项目文件。
- 后续如需恢复历史，由 control-plane 通过 OpenSandbox 读取容器内 transcript 或由 Codex app-server resume 返回历史。

### 明确不保存

- 不新增 `agent_messages` 表。
- 不新增 `agent_events` 表。
- 不把 Codex/Claude transcript 复制到 Java 数据库。
- 不把 provider API key 明文写入数据库。

## 表设计

### projects

项目表，表示用户创建的一个工作区。

| 字段 | 作用 |
|---|---|
| `id` | 项目唯一 ID |
| `name` | 项目名称 |
| `description` | 项目描述 |
| `workspace_key` | 工作空间标识，用于 OpenSandbox workspace 或持久目录 |
| `status` | `active`、`archived` 等项目状态 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

### agent_sessions

核心会话表，是新架构的工作单元。它只保存连接和恢复所需的元数据，不保存聊天内容。

| 字段 | 作用 |
|---|---|
| `id` | 本系统 agent session ID，前端和 API 使用 |
| `project_id` | 归属项目 |
| `provider` | `codex`、`claude` |
| `runner_mode` | `codex_exec_resume`、`codex_app_server`、`claude_sdk` |
| `sandbox_id` | OpenSandbox 返回的 sandbox ID |
| `bridge_session_id` | 容器内 `agent-bridge` session ID |
| `bridge_port` | `agent-bridge` 在容器内监听的端口 |
| `workspace_path` | 容器内工作目录，例如 `/workspace` |
| `external_session_id` | Codex/Claude 自己的 session/thread ID |
| `sandbox_status` | `creating`、`ready`、`expired`、`deleted`、`failed` |
| `session_status` | `ready`、`running`、`disconnected`、`failed`、`terminated` |
| `expires_at` | sandbox 过期时间 |
| `last_active_at` | 最近连接、执行或心跳时间 |
| `env_fingerprint` | 注入环境的摘要，用于排查配置变化，不保存明文 key |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

`external_session_id` 是恢复连续对话的关键字段。MVP 使用 `codex exec + resume` 时，第一轮执行完成后提取 Codex session id 并保存，下一轮用该值执行 `codex exec resume <external_session_id>`。

`bridge_session_id` 是 control-plane 连接容器内 `agent-bridge` 的句柄。control-plane 不直接解析 Codex/Claude 的完整协议，而是通过该 ID 调用 bridge 的 message、stream、transcript API。

### deployments

部署记录表，直接绑定 `project_id + agent_session_id`。

| 字段 | 作用 |
|---|---|
| `id` | 部署记录 ID |
| `project_id` | 归属项目 |
| `agent_session_id` | 触发部署的 agent session |
| `sandbox_id` | 部署来源 sandbox |
| `status` | `pending`、`running`、`success`、`failed` |
| `source_ref` | 来源引用，例如 commit hash、workspace path 或快照 ID |
| `preview_url` | 预览地址 |
| `deploy_url` | 正式部署地址 |
| `logs` | 部署日志摘要或 JSON |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

## API 方向

```text
POST   /projects
GET    /projects
GET    /projects/{projectId}

POST   /projects/{projectId}/agent-sessions
GET    /projects/{projectId}/agent-sessions
GET    /agent-sessions/{sessionId}
DELETE /agent-sessions/{sessionId}

POST   /agent-sessions/{sessionId}/messages
GET    /agent-sessions/{sessionId}/events/stream

GET    /agent-sessions/{sessionId}/files
GET    /agent-sessions/{sessionId}/files/read
POST   /agent-sessions/{sessionId}/files/write

GET    /agent-sessions/{sessionId}/logs
GET    /agent-sessions/{sessionId}/preview
POST   /agent-sessions/{sessionId}/deployments
```

`POST /agent-sessions/{sessionId}/messages` 负责把用户输入发给容器内 runner。它可以同步返回 accepted，也可以返回本轮 run id；实际过程由 SSE 推送。

## 容器内 Agent Bridge

`agent-bridge` 是运行在 OpenSandbox 容器内的轻量服务。它不是完整 `yepanywhere` 产品，而是吸收 `yepanywhere` 的 agent host 思路，保留最小闭环。

### 目标

- 在容器内管理 Codex/Claude 会话生命周期。
- 把 Codex/Claude 原始事件归一化为稳定的 bridge event。
- 向 control-plane 暴露 SSE 或 WebSocket stream。
- 把 transcript、session index 和短时 replay buffer 留在容器 workspace。
- 支持后续从 `codex exec + resume` 平滑升级到 `codex app-server`。

### 内部 API

```text
GET  /healthz

POST /v1/sessions
GET  /v1/sessions/{bridgeSessionId}

POST /v1/sessions/{bridgeSessionId}/messages
GET  /v1/sessions/{bridgeSessionId}/events/stream

POST /v1/sessions/{bridgeSessionId}/interrupt
POST /v1/sessions/{bridgeSessionId}/approvals/{approvalId}

GET  /v1/sessions/{bridgeSessionId}/transcript
```

### 与 control-plane 的边界

control-plane 负责 OpenSandbox 生命周期、鉴权、项目路由和页面 API；`agent-bridge` 负责容器内 Agent 会话、事件归一化和 transcript 读取。control-plane 可以转发 bridge 的 SSE，但不把 bridge event 写入数据库。

### Provider 必做范围

`agent-bridge` 需要实现两个 provider，二者能力对齐到同一套 bridge event：

| Provider | 底层实现 | 会话恢复 | 实时输出 | 批准/中断 |
|---|---|---|---|---|
| `codex` | MVP 使用 `codex exec --json` / `codex exec resume --json`；增强模式使用 `codex app-server --listen stdio://` | `external_session_id` 保存 Codex session/thread id | exec 模式解析 JSON lines；app-server 模式解析 JSON-RPC notification | exec 模式先使用容器隔离下的自动批准策略；app-server 模式接入 command/file approval |
| `claude` | `@anthropic-ai/claude-agent-sdk` 的 `query()` | `resume` 传入 Claude session id | SDK async iterator 输出 partial/final message | `canUseTool`、`AbortController`、`sdkQuery.interrupt()` |

两个 provider 都必须输出同一类 bridge event：

```text
connected
session_started
run_started
assistant_message
assistant_delta
reasoning
tool_started
tool_output
file_changed
approval_requested
status
error
complete
heartbeat
```

control-plane 和 web 只依赖 bridge event，不依赖 Codex/Claude 原始消息结构。

`tool_started` 和 `tool_output` 必须带同一个 `toolCallId`。这是从 `yepanywhere` 前端实现里得到的关键约束：页面不能只靠 `toolName` 或事件顺序猜测工具结果属于哪个调用，否则并发命令、连续文件编辑、重连 replay 时会把输出挂到错误的工具行上。`tool_output` 使用结构化 `result` 承载 `stdout`、`stderr`、`exitCode`、`durationMs`、`truncated`；`file_changed` 承载 `path`、`changeType`、`patch`、`diffText`、`summary`，以支撑前端 `IN/OUT` 和 diff preview。SSE 传输层使用 `{ seq, event }` 包裹 bridge event，并把 `seq` 写入 SSE `id`，便于断线续传和去重。

## Runner 策略

### MVP：`codex exec + resume`

第一轮：

```bash
codex exec --json --skip-git-repo-check "<user prompt>"
# agent-bridge 通过 child_process cwd=/workspace 控制工作目录
```

后续轮次：

```bash
codex exec resume --json --skip-git-repo-check <external_session_id> "<user prompt>"
# resume 子命令不支持 -C/--cd，同样通过 child_process cwd=/workspace 控制工作目录
```

该模式每轮进程可退出，但通过 Codex session id 保持上下文连续，更适合先与 OpenSandbox command API 打通。

### 后续增强：`codex app-server`

当需要真正进程级双向长连接时，切到：

```text
codex app-server --listen stdio://
thread/start 或 thread/resume
turn/start / turn/steer
```

该模式参考 `yepanywhere`，适合更完整的批准流、实时 steer、进程 liveness 管理和多路重连合流。

### Claude：`claude-agent-sdk query`

Claude provider 必须使用官方 `@anthropic-ai/claude-agent-sdk`，不直接解析 Claude CLI stdout：

```text
query({
  prompt: messageQueue.generator(),
  options: {
    cwd: "/workspace",
    resume: external_session_id,
    includePartialMessages: true,
    canUseTool,
    abortController,
    model,
    env
  }
})
```

SDK 输出的 async iterator 进入 bridge Process，由统一 replay buffer 和 SSE subscription 转发。Claude session id 从 SDK message 中提取并回写到 `external_session_id`。

## yepanywhere Codex 推流参考

本设计参考 `https://github.com/kzahel/yepanywhere` 当前 `main` 分支（`efa8ced`）。`yepanywhere` 是 MIT 项目，README 明确其思路是复用 CLI 自己的持久化，不新建消息数据库；这与本项目“消息和事件留在容器内”的方向一致。

### 推流链路

`yepanywhere` 的 Codex 主路径不是简单 pty 输出转发，而是：

```text
CodexProvider
  -> spawn("codex", ["app-server", "--listen", "stdio://"])
  -> JSON-RPC initialize / initialized
  -> thread/start 或 thread/resume
  -> turn/start
  -> nextNotification()
  -> convertNotificationToSDKMessages()
  -> Process.processMessages()
  -> createSessionSubscription()
  -> client stream
```

关键源码位置：

- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:396`：启动 `codex app-server --listen stdio://`。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1130`：`thread/resume`。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1134`：`thread/start`。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1212`：`turn/start`。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1230`：等待 app-server notification。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1603`：把 Codex notification 转成统一 SDK message。
- `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:1451`：消费 provider iterator 并广播 message。
- `/tmp/yepanywhere-analysis/packages/server/src/subscriptions.ts:98`：先订阅再快照，避免连接竞态。

### Notification 到前端事件

Codex app-server 的通知主要包括：

- `item/started`
- `item/completed`
- `turn/completed`
- `thread/tokenUsage/updated`
- `error`

`yepanywhere` 的处理方式是先把不同 Codex item 归一成内部 item：

- `reasoning` -> assistant thinking message。
- `agent_message` / `plan` -> assistant message。
- `command_execution` -> Bash `tool_use`，完成时再追加 `tool_result`。
- `file_change` -> Edit `tool_use`，完成时追加文件变更结果。
- `mcp_tool_call` -> MCP tool use/result。

随后 `Process` 做三件事：

1. 给消息补 timestamp。
2. 放入 15 到 30 秒的双桶 replay buffer。
3. 对订阅者 emit `message`、`status`、`error`、`complete` 等 stream event。

`createSessionSubscription()` 再做：

1. 先订阅 process 事件。
2. 发送 `connected`。
3. replay `process.getMessageHistory()`。
4. 持续转发 live message。
5. 每 30 秒 heartbeat。

### 对本项目的转化

`agent-bridge` 应复用这个思路，但缩小范围：

- 保留：Codex app-server JSON-RPC client、session process、短时 replay、heartbeat、approval、interrupt。
- 保留：`connected -> replay -> live -> complete/error` 的 stream 顺序。
- 保留：Codex item 到稳定 bridge event 的归一化层。
- 删除：yepanywhere UI、relay、端到端加密、移动端通知、项目扫描、上传、设备控制。
- 删除：服务端对消息的持久数据库；持久历史读取容器内 Codex transcript。

建议 bridge event 不直接等同 yepanywhere SDKMessage，而是定义更薄的项目协议：

```text
connected
session_started
run_started
assistant_message
assistant_delta
reasoning
tool_started
tool_output
file_changed
approval_requested
status
error
complete
heartbeat
```

其中 `assistant_message`、`tool_output`、`file_changed` 都来自 Codex/Claude 事件归一化；它们只作为 SSE 传输事件，不进入 Java 数据库。

## yepanywhere Claude 推流参考

`yepanywhere` 的 Claude 路线比 Codex 薄：它直接使用官方 `@anthropic-ai/claude-agent-sdk`。

```text
ClaudeProvider
  -> MessageQueue
  -> query({ prompt: queue.generator(), options })
  -> SDK async iterator
  -> wrapIterator()
  -> Process.processMessages()
  -> createSessionSubscription()
  -> client stream
```

关键源码位置：

- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:457`：调用 `query()` 启动或恢复 Claude SDK 会话。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:461`：通过 `resume` 恢复已有 Claude session。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:471`：通过 `canUseTool` 接入工具批准。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:474`：启用 `includePartialMessages` 获取实时 partial message。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:518`：暴露 Claude 子进程 liveness 检查。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:564`：消费 SDK async iterator。
- `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:640`：把 SDK message 轻量转换为内部统一 message。

对本项目的转化：

- 保留：`query()`、`MessageQueue`、`canUseTool`、`AbortController`、`interrupt()`、spawn wrapper、partial message。
- 保留：Claude SDK message 到 bridge event 的归一化层。
- 删除：远程 SSH executor、yepanywhere 特定 session sync、移动端通知和 relay。
- transcript 仍以容器内 Claude/Codex 自身记录为真实来源。

## yepanywhere 前端对话展示参考

当前 `apps/web` 的对话面板仍是 task 事件账本：`ProjectConversationPanel` 依赖 `selectedTask`，把 `TaskConversationMessage` 通过 `toConversationEvents()` 转成 `ConversationEventCard`，再用彩色卡片展示 `user_message`、`planning_result`、`runtime_command`、`runtime_output` 等内部事件名。这个展示方式适合调试，但不适合用户使用：它暴露了实现细节，消息被拆成离散卡片，命令、输出、文件变更和助手回复没有组成一轮可理解的 agent turn。

`yepanywhere` 的前端实现更接近我们目标体验。它的核心不是简单 UI 样式，而是一条渲染管线：

```text
raw provider/session messages
  -> preprocessMessages()
     -> pair tool_use / tool_result by tool id
     -> collapse session setup
     -> mark streaming text/thinking/tool status
     -> enrich WriteStdin with linked command/file metadata
  -> RenderItem[]
  -> groupItemsIntoTurns()
     -> user_prompt 独立气泡
     -> assistant items 合并成一轮 assistant-turn
  -> RenderItemComponent
     -> TextBlock / ThinkingBlock / ToolCallRow / UserPromptBlock / SystemMessage
```

关键源码位置：

- `/tmp/yepanywhere-analysis/packages/client/src/components/MessageList.tsx:16`：`groupItemsIntoTurns()` 把连续 assistant item 合并为一轮回复，用户输入单独显示。
- `/tmp/yepanywhere-analysis/packages/client/src/components/MessageList.tsx:184`：滚动逻辑只在用户接近底部时自动跟随，并用 `ResizeObserver` 处理 markdown、diff 等异步渲染导致的高度变化。
- `/tmp/yepanywhere-analysis/packages/client/src/lib/preprocessMessages.ts:39`：纯函数预处理消息，配对工具调用和工具结果。
- `/tmp/yepanywhere-analysis/packages/client/src/lib/preprocessMessages.ts:341`：处理 `tool_use`，以工具调用 id 建立索引。
- `/tmp/yepanywhere-analysis/packages/client/src/lib/preprocessMessages.ts:488`：处理 `tool_result`，把结果挂回对应工具行。
- `/tmp/yepanywhere-analysis/packages/client/src/components/RenderItemComponent.tsx:155`：按 `RenderItem.type` 分发到文本、思考、工具、用户输入、系统消息组件。
- `/tmp/yepanywhere-analysis/packages/client/src/components/blocks/ToolCallRow.tsx:20`：工具调用统一渲染为一行，可折叠、可展开、带 pending/complete/error/aborted 状态。
- `/tmp/yepanywhere-analysis/packages/client/src/components/renderers/tools/index.tsx:5`：工具名 alias 和 tool renderer registry，例如 `exec_command -> Bash`、`apply_patch -> Edit`。
- `/tmp/yepanywhere-analysis/packages/client/src/components/renderers/tools/BashRenderer.tsx:375`：命令输出以 `IN/OUT` 预览展示，完整内容进 modal，避免长 stdout 淹没对话。
- `/tmp/yepanywhere-analysis/packages/client/src/components/renderers/tools/EditRenderer.tsx:415`：文件修改以 diff preview 展示，长 diff 可展开到 modal。
- `/tmp/yepanywhere-analysis/packages/client/src/hooks/useStreamingContent.ts:72`：流式内容先在 hook 内聚合，再以 50ms 节流刷新 React 状态。
- `/tmp/yepanywhere-analysis/packages/client/src/components/MessageInput.tsx:151`：输入框只有发送、队列、停止、附件、模式等少量必要动作，不把“生成计划/执行命令/运行任务”暴露成多按钮。

对本项目的转化结论：

1. 前端不再展示 `ConversationEventCard` 这种原始事件卡片。
2. 新建 `AgentConversationView`，把 bridge event 转成用户可读的 turn-based 对话。
3. 用户输入显示为紧凑气泡；助手一轮回复显示为带时间线的 `assistant-turn`。
4. `assistant_delta` 更新当前 streaming text block；`assistant_message` 结束或替换最终文本。
5. `reasoning` 默认折叠，只显示“正在思考”或“思考过程”，用户主动展开时才看细节。
6. `tool_started` 创建工具行，`tool_output` 通过 `toolCallId` 回填工具结果。
7. 命令工具优先显示一行摘要和 `IN/OUT` 短预览，完整 stdout/stderr 放到可展开详情或 modal。
8. 文件变更工具优先显示文件名、变更类型和 diff 预览，完整 diff 放到详情层。
9. `status`、`error`、`complete` 是轻量系统行，不再占用大卡片。
10. pending message、queued message、disconnect/reconnect、heartbeat 状态要在对话底部或输入框附近轻量展示。

推荐前端渲染数据模型：

```text
BridgeEvent
  -> AgentRenderItem
     user_prompt
     assistant_text
     reasoning
     tool_call
     file_change
     system_status
     error
  -> AgentTurn
     id
     runId
     userPrompt?
     assistantItems[]
     status
```

推荐组件边界：

- `AgentConversationPanel`：替换现有 task-first 对话面板，只关心 project、agent session、connection、provider、sandbox 状态。
- `AgentConversationView`：负责滚动、历史加载、pending/queued message 和 turn 列表。
- `AgentTurnGroup`：展示一轮 assistant turn。
- `AgentUserPrompt`：展示用户输入、附件和 pending 状态。
- `AgentContentRenderer`：按 item 类型分发。
- `AgentToolRow`：统一工具行，承接 Bash、Edit/FileChange、Read/Write、Search、Plan/Todo 等 tool renderer。
- `AgentMessageComposer`：替换现在多个按钮的输入区，只保留发送、停止、队列、附件和必要模式入口。

第一版只需要实现 `Bash`、`Edit/FileChange`、`Read/Write`、`Status/Error` 四类 renderer。其他未知工具使用 fallback 摘要，默认折叠原始 JSON。这样既能快速让 Codex/Claude 对话变得可读，又不把 yepanywhere 的完整 UI、移动端、relay、通知、上传体系照搬进来。

## 密钥与安全

- 前端不接触 provider key。
- control-plane 从 `.env`、K8s Secret 或部署环境读取 `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_MODEL`、`OPEN_SANDBOX_API_KEY`。
- 创建 OpenSandbox sandbox 时将 provider 配置作为容器 env 注入。
- 创建 OpenSandbox sandbox 时额外注入 `AGENT_BRIDGE_TOKEN`，control-plane 调 bridge 内部 API 时必须通过 `X-Agent-Bridge-Token` 或 `Authorization: Bearer` 传入。
- 数据库只保存 `env_fingerprint`，不保存明文 key。
- 日志与 SSE payload 必须过滤 `OPENAI_API_KEY`、`OPEN_SANDBOX_API_KEY`、`X-EXECD-ACCESS-TOKEN` 等敏感值。

## SSE 设计入口

SSE 只负责把容器内 `agent-bridge` 的实时输出转发到页面，不负责成为新的持久事件源。这里的 event 是传输事件，不对应数据库 `agent_events` 表。断线恢复优先通过容器内 transcript、bridge replay buffer 或 Codex/Claude resume 能力完成。

推荐链路：

```text
browser EventSource
  -> control-plane /agent-sessions/{sessionId}/events/stream
     -> OpenSandbox port/proxy
        -> agent-bridge /v1/sessions/{bridgeSessionId}/events/stream
           -> Codex/Claude live events
```

后续需要单独细化：

1. `codex exec --json` 和 `codex app-server` 输出如何归一化成 bridge event。
2. `agent-bridge` replay buffer 大小、TTL 和断线补发策略。
3. 页面刷新后如何从容器内 transcript 恢复历史。
4. OpenSandbox proxy、control-plane SSE 与浏览器 EventSource 的背压、断开和取消策略。

## 验收标准

1. 新需求设计中不再依赖 task。
2. control-plane 只保存 session 路由元数据，不保存 Codex/Claude 消息表。
3. 第一版能通过 `agent_session -> OpenSandbox -> agent-bridge -> codex exec/resume -> SSE -> 页面` 跑通连续对话。
4. sandbox 销毁后，系统明确知道该 session 是否还能恢复；恢复能力依赖持久 workspace 或外部 session id。

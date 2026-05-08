# Java + OpenSandbox + Agent Dialog 基础需求设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 需求背景

本项目整体设计重新开始。本版需求设计以用户指定的基础架构为准：

```text
apps/web
  -> apps/control-plane
     -> OpenSandbox
        -> sandbox container
           -> apps/agent-dialog
              -> Codex CLI / Codex app-server
              -> Claude Code / @anthropic-ai/claude-agent-sdk
           -> /workspace/projects/<projectId>
```

Java 作为后台控制面，模块目录固定为 `apps/control-plane`。OpenSandbox 负责容器生命周期、文件、命令、端口和后续 K8s/Docker runtime 抽象；项目自研一个参考 yepanywhere 思路的 `agent-dialog`，运行在容器内，负责与 Codex、Claude 建立会话、处理流式事件、工具调用、批准、中断和 transcript 恢复。

本设计是“需求设计”，不是实施计划。它只确定第一版要做什么、边界在哪里、关键 API 和验收条件是什么。

## 版本更新（2026-05-08）

- Codex 运行模式已收敛为 `codex_app_server`。
- `codex_exec` 不再作为本项目当前实现选项。
- 文档中历史 `codex_exec` 描述仅用于记录演进过程，不作为后续执行依据。

## 外部参考结论

### OpenSandbox

OpenSandbox 官方文档将其定位为面向 AI 应用的通用 sandbox 平台，包含 SDK/CLI/MCP、协议、生命周期控制面、Docker/Kubernetes runtime、容器内 `execd` 和网络安全面。其 SDK 能力覆盖 sandbox 创建、查询、暂停/恢复、删除、端口解析、命令执行、文件管理、指标和 egress 策略。官方仓库 README 也明确提供 Java/Kotlin SDK，并内置 Docker 和 Kubernetes runtime、命令/文件系统/code interpreter 实现。

对本项目的转化：

- Java control-plane 使用 OpenSandbox Java/Kotlin SDK 作为容器生命周期和基础文件/命令能力入口。
- control-plane 不为 OpenSandbox 生命周期、文件、命令、端口解析手写 HTTP client；所有 OpenSandbox 能力统一经官方 SDK 和 `SandboxGateway` 适配层进入系统。
- 本项目不再自研第一层 sandbox Pod 管理器。
- 容器内复杂 Agent 会话不直接塞进 Java，而由 `agent-dialog` 承接。

### yepanywhere

yepanywhere 是一个面向 Claude Code 和 Codex 的自托管 Web UI。README 强调：无云账号、无新数据库、复用 CLI 自身 session history、server-owned processes、流式输出、diff、approval、移动端友好和断线后继续运行。其价值不在 UI 可照搬，而在“Agent 进程由服务端持有，客户端订阅事件并发出控制命令”的架构。

对本项目的转化：

- 自研 `agent-dialog` 只吸收 provider/session/process/subscription/replay/approval 的架构思想。
- 不实现 yepanywhere 的远程 relay、E2E 加密、移动推送、设备控制、文件上传和完整 UI。
- 不把 yepanywhere 当依赖嵌入，也不复制其产品边界。

参考来源：

- [OpenSandbox Architecture](https://open-sandbox.ai/overview/architecture)
- [OpenSandbox GitHub](https://github.com/alibaba/OpenSandbox)
- [yepanywhere GitHub](https://github.com/kzahel/yepanywhere)

## 目标

第一版要形成一个可验证的 AI coding sandbox 主链路：

1. 用户在 Web 工作台创建项目。
2. 创建项目时用户必须选择 `codex` 或 `claude`，该 provider 保存为项目固定属性，第一版创建后不允许修改。
3. Java control-plane 只保存项目元数据，不创建 agent session，不创建 OpenSandbox sandbox，也不连接 `agent-dialog`。
4. 用户进入项目工作台时，Web 调用 Java control-plane 的 `POST /projects/{projectId}/session` 创建或恢复 session/sandbox。
5. Java control-plane 从项目元数据读取固定 provider，创建或恢复项目级 session，并通过 OpenSandbox 创建或恢复 sandbox。
6. sandbox 容器内启动 `agent-dialog`。
7. Java control-plane 通过 OpenSandbox 端口代理或 endpoint 调用 `agent-dialog` 内部管理 API。
8. `agent-dialog` 使用项目固定 provider，启动或恢复对应 Codex/Claude 会话。
9. Java control-plane 返回项目级 `agent-dialog` 浏览器访问入口。
10. Web 直接连接 sandbox 暴露的 `agent-dialog` HTTP/SSE API。
11. 用户消息发送到 `agent-dialog`，provider 与容器内 CLI/SDK 交互。
12. `agent-dialog` 把 provider 原始事件归一化成稳定 `AgentEvent`。
13. Web 展示 turn-based 对话、思考、命令、文件变更、批准请求、错误和完成状态。
14. 项目文件留在 sandbox workspace，Codex/Claude transcript 留在容器内或 provider 原生目录。

## 非目标

第一版不做以下内容：

- 多租户账号系统和复杂权限中心。
- yepanywhere 的远程 relay、移动推送、E2E 加密、设备控制、文件上传。
- 完整 Web IDE、多人协作编辑和复杂 diff review 流。
- 真实生产部署系统。
- 把 Codex/Claude 消息全文复制进 Java 数据库。
- 自研底层 K8s Pod 管理替代 OpenSandbox。
- 一次性支持所有 Agent provider；第一版只要求 Codex 和 Claude。

## 推荐方案

### 方案 A：Java 直连 Codex/Claude

Java control-plane 直接在宿主机或容器外启动 Codex/Claude 进程。实现简单，但 provider 进程、workspace、文件权限和容器隔离边界会混在一起，也不利于后续多 sandbox 并发。

结论：不推荐。

### 方案 B：Java + OpenSandbox + 容器内 agent-dialog

Java control-plane 只负责产品 API、项目元数据、OpenSandbox 生命周期、`agent-dialog` readiness 和浏览器访问凭证下发。容器内 `agent-dialog` 负责 provider 进程、session、事件归一化、HTTP/SSE runtime API 和 transcript。workspace 与 Agent 进程在同一个 sandbox 内。

结论：推荐作为第一版主线。

### 方案 C：完整复刻 yepanywhere

直接把 yepanywhere 的 server/UI/remote/access 体系作为主线。短期能参考成熟能力，但会引入大量与本项目目标无关的移动端、relay、远程访问和设备控制复杂度。

结论：只参考架构思想，不复刻产品。

## 系统架构

第一版采用项目级唯一运行态：

```text
project 1:1 agent_session 1:1 OpenSandbox sandbox 1:1 agent-dialog session
```

因此，一个项目不会有第二个 session，也不会同时绑定多个 sandbox。重新开始运行态需要删除或重建该项目的 session/sandbox。

```text
Browser
  -> apps/web
     -> Java control-plane API
        -> PostgreSQL / MyBatis-Plus
           -> projects
           -> agent_sessions
           -> sandbox_bindings
           -> deployments
        -> OpenSandbox Java SDK
           -> OpenSandbox server
              -> Docker / Kubernetes runtime
                 -> sandbox container
                    -> execd
                    -> agent-dialog
                       -> ProviderRegistry
                       -> CodexProvider
                       -> ClaudeProvider
                       -> SessionSupervisor
                       -> ReplayBuffer
                   -> /workspace/projects/<projectId>
     -> 返回 agentDialogPublicBaseUrl
  -> 浏览器直连 agent-dialog runtime API / SSE
```

## 模块职责

### `apps/control-plane`

职责：

- 提供项目、Agent session、文件和部署占位 API；预览后续单独设计。
- 创建或恢复项目级 sandbox/session 后，向 Web 返回 `agentDialogPublicBaseUrl`。
- 使用 OpenSandbox Java/Kotlin SDK 创建、恢复、续期、删除 sandbox。
- 保存项目元数据和 session 路由元数据。
- 仅在创建 session、readiness、内部诊断时调用 `agent-dialog` 内部 API。
- 不代理 `agent-dialog` 的 message、stream、interrupt、approval、transcript runtime API。
- 不保存 provider API key 明文。
- 不保存 Codex/Claude 完整消息数据库。

推荐 Java 模块：

- `control-plane-app`：Spring Boot 启动、Controller、DTO。
- `control-plane-common`：配置、异常、HTTP 工具、ID 生成。
- `control-plane-postgres-mybatis`：表结构、Entity、Mapper、XML SQL。
- `control-plane-sandbox-core`：OpenSandbox 抽象接口。
- `control-plane-opensandbox`：OpenSandbox SDK 适配。
- `control-plane-agent-session`：Agent session 应用服务。

### `apps/agent-dialog`

运行位置：sandbox 容器内。

职责：

- 管理 provider 进程生命周期。
- 管理容器内 session index、运行状态和短时 replay buffer。
- 与 Codex/Claude 通信。
- 将 provider 原始事件转为统一 `AgentEvent`。
- 接收用户消息、中断和批准操作。
- 读取 provider 原生 transcript 或 session history。
- 对敏感环境变量做日志脱敏。

第一版建议使用 TypeScript/Node 实现，因为 Codex/Claude 生态、SSE、JSON-RPC 和 Claude SDK 接入更自然。

### `apps/web`

职责：

- 项目列表和项目创建。
- 项目创建时选择固定 provider，Agent session 创建和连接状态展示。
- 对话 composer。
- turn-based 消息视图。
- 工具调用行、命令输出、文件变更和批准请求展示。
- 文件树、日志和部署占位入口；预览入口第一版只展示占位，不接真实 API。

第一版 UI 不做营销页，默认打开工作台。

### `deploy/opensandbox`

职责：

- 定义 sandbox 镜像构建方式。
- 定义 `agent-dialog` 启动命令。
- 定义 OpenSandbox server、Docker/K8s runtime、本地开发配置样例。
- 定义 provider key 通过环境变量或 Secret 注入的方式。

## 数据所有权

### Java 数据库保存

- `projects`：项目元数据。
- `agent_sessions`：本系统 session 元数据；第一版每个 project 只能有一条。
- `sandbox_bindings`：project/session 与 OpenSandbox sandbox/endpoint 的绑定；第一版每个 project 只能有一个 active binding。
- `deployments`：部署占位记录。

### sandbox 内保存

- `/workspace/projects/<projectId>`：项目文件。
- provider 原生 transcript、session history 或 `.codex` / Claude 相关会话文件。
- `agent-dialog` 的 session index 和短时 replay buffer。

### 明确不保存

- Java 数据库不保存完整 `agent_messages` 表。
- Java 数据库不保存完整 `agent_events` 表。
- Java 数据库不保存 provider API key 明文。
- 前端不保存或接触 provider key。

## 核心数据模型

### `projects`

| 字段 | 说明 |
|---|---|
| `id` | 项目 ID |
| `name` | 项目名称 |
| `description` | 项目描述 |
| `provider` | 项目固定 provider：`codex` / `claude`，创建后第一版不允许修改 |
| `runner_mode` | 由 provider 派生的默认 runner mode：`codex_app_server` / `claude_sdk` |
| `workspace_key` | workspace 标识 |
| `status` | `active` / `archived` |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

### `agent_sessions`

| 字段 | 说明 |
|---|---|
| `id` | 本系统 session ID |
| `project_id` | 项目 ID，唯一 |
| `provider` | `codex` / `claude` |
| `runner_mode` | `codex_app_server` / `claude_sdk` |
| `agent_dialog_session_id` | 容器内 agent-dialog session ID |
| `external_session_id` | Codex/Claude 原生 session ID |
| `status` | `creating` / `ready` / `running` / `waiting_approval` / `failed` / `terminated` |
| `last_error` | 最近一次创建或恢复失败原因 |
| `last_active_at` | 最近活动时间 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

### `sandbox_bindings`

| 字段 | 说明 |
|---|---|
| `id` | 绑定 ID |
| `project_id` | 项目 ID，唯一 |
| `agent_session_id` | session ID |
| `opensandbox_id` | OpenSandbox sandbox ID |
| `agent_dialog_base_url` | agent-dialog endpoint |
| `workspace_path` | 容器内 workspace |
| `status` | `creating` / `ready` / `expired` / `deleted` / `failed` |
| `expires_at` | 过期时间 |
| `last_error` | 最近一次 OpenSandbox、endpoint 或 agent-dialog readiness 失败原因 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

### `deployments`

第一版仅做产品入口和记录，不做真实生产部署。

| 字段 | 说明 |
|---|---|
| `id` | 部署 ID |
| `project_id` | 项目 ID |
| `agent_session_id` | session ID |
| `status` | `pending` / `running` / `success` / `failed` |
| `source_ref` | workspace 路径、commit 或快照标识 |
| `preview_url` | 预览 URL |
| `deploy_url` | 部署 URL |
| `logs` | 日志摘要 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

## API 需求

### Java Control-plane API

```text
GET    /healthz

POST   /projects
GET    /projects
GET    /projects/{projectId}

POST   /projects/{projectId}/session
GET    /projects/{projectId}/session
DELETE /projects/{projectId}/session

GET    /projects/{projectId}/files
GET    /projects/{projectId}/files/read

POST   /projects/{projectId}/deployments
GET    /projects/{projectId}/deployments
```

`GET /projects` 返回项目卡片 DTO，用于项目管理首页展示：

```json
{
  "items": [
    {
      "projectId": "project_123",
      "name": "Todo App",
      "description": "A small task tracker",
      "provider": "codex",
      "runnerMode": "codex_app_server",
      "projectStatus": "active",
      "sandboxStatus": "not_started",
      "lastError": null,
      "lastEditedAt": "2026-05-07T03:00:00Z"
    }
  ]
}
```

`POST /projects/{projectId}/session` 和 `GET /projects/{projectId}/session` 返回统一 `ProjectSessionView`：

```json
{
  "project": {
    "projectId": "project_123",
    "name": "Todo App",
    "provider": "codex",
    "runnerMode": "codex_app_server",
    "status": "active"
  },
  "session": {
    "agentSessionId": "as_123",
    "agentDialogSessionId": "adlg_123",
    "provider": "codex",
    "runnerMode": "codex_app_server",
    "sessionStatus": "ready",
    "externalSessionId": null,
    "lastActiveAt": "2026-05-06T08:00:00Z"
  },
  "sandbox": {
    "opensandboxId": "sbx_123",
    "sandboxStatus": "ready",
    "workspacePath": "/workspace/projects/project_123",
    "agentDialogPublicBaseUrl": "https://sandbox.example.com/proxy/8787",
    "expiresAt": "2026-05-06T09:00:00Z"
  },
  "runtimeAccess": {
    "authMode": "none"
  },
  "browserLease": {
    "browserClientId": "browser_abc123",
    "replacedPrevious": false
  }
}
```

该响应不得包含 provider key、OpenSandbox API key 或内部 `AGENT_DIALOG_TOKEN`。内部 MVP 阶段暂不设计浏览器 token，`runtimeAccess.authMode` 固定为 `none`；后续安全阶段再补 runtime 鉴权。

### Agent Dialog 内部 API

这些 API 分为两类：

- 内部管理 API：只允许 Java control-plane 调用，需要 `AGENT_DIALOG_TOKEN`。
- 浏览器 runtime API：内部 MVP 阶段允许 Web 直连调用，暂不设计浏览器 token。

```text
GET    /healthz

POST   /v1/sessions
GET    /v1/sessions/{agentDialogSessionId}
POST   /v1/sessions/{agentDialogSessionId}/messages
GET    /v1/sessions/{agentDialogSessionId}/events/stream
POST   /v1/sessions/{agentDialogSessionId}/interrupt
POST   /v1/sessions/{agentDialogSessionId}/approvals/{approvalId}
GET    /v1/sessions/{agentDialogSessionId}/transcript
```

## AgentEvent 协议

SSE 传输统一使用：

```json
{
  "seq": 12,
  "sessionId": "as_123",
  "runId": "run_456",
  "type": "tool_output",
  "timestamp": "2026-05-06T12:00:00Z",
  "payload": {}
}
```

第一版事件类型：

- `connected`
- `session_started`
- `run_started`
- `user_message`
- `assistant_delta`
- `assistant_message`
- `reasoning`
- `tool_started`
- `tool_output`
- `file_changed`
- `approval_requested`
- `status`
- `error`
- `complete`
- `heartbeat`

工具事件必须用 `toolCallId` 配对：

```json
{
  "type": "tool_output",
  "payload": {
    "toolCallId": "tool_1",
    "toolName": "bash",
    "stdout": "ok",
    "stderr": "",
    "exitCode": 0,
    "durationMs": 123,
    "truncated": false
  }
}
```

## Provider 需求

### CodexProvider

第一版 Codex runner mode 固定为：

- `codex_app_server`：通过 Codex app-server JSON-RPC 维持长连接。

CodexProvider 必须输出统一 `AgentEvent`，不把 Codex 原始 JSON 直接暴露给 Web。

### ClaudeProvider

优先使用官方 `@anthropic-ai/claude-agent-sdk`。第一版需求：

- 支持启动新会话。
- 支持通过 `external_session_id` 恢复会话。
- 支持 partial message / streaming。
- 支持工具批准回调。
- 支持 AbortController 中断。
- 支持把 SDK message 转为统一 `AgentEvent`。

## 运行流程

### 创建 session

```text
Web
  -> POST /projects/{projectId}/session
  -> 请求包含 browserClientId
  -> Java 查询 project 是否已有 session/sandbox
  -> Java 从 project 读取固定 provider/runner_mode
  -> 如果已有 ready/running/waiting_approval session，直接返回现有 session
  -> Java 创建 agent_sessions 记录
  -> Java 调 OpenSandbox 创建或恢复 sandbox
  -> Java 等待 agent-dialog /healthz
  -> Java 调 agent-dialog POST /v1/sessions
  -> Java 写 sandbox_bindings
  -> 返回 session + agentDialogPublicBaseUrl + runtimeAccess.authMode=none + browserLease
```

约束：

- Web 进入项目工作台时调用 `POST /projects/{projectId}/session`，不是等到首次发送消息时才调用。
- 同一项目第一版只允许一个浏览器工作台访问；新浏览器携带新的 `browserClientId` 调用该接口时，会接管项目工作台。
- 被接管的旧浏览器通过 `agent-dialog` SSE 收到 `browser_takeover` 后中断连接。
- 接管只中断旧浏览器访问，不主动中断容器内 provider run。

### 创建项目

```text
Web
  -> POST /projects
  -> Java 校验 provider 为 codex 或 claude
  -> Java 写 vw_projects，包括固定 provider 和派生 runner_mode
  -> 返回 project
```

约束：

- 创建项目不会创建 `agent_sessions`。
- 创建项目不会创建 `sandbox_bindings`。
- 创建项目不会调用 OpenSandbox。
- 创建项目不会连接 `agent-dialog`。
- provider 在创建项目时确定，创建后第一版不允许修改。
- runnerMode 由 provider 派生：`codex -> codex_app_server`，`claude -> claude_sdk`。
- 首条用户消息在创建或恢复 session 后发送给 `agent-dialog`；项目元数据本身不代表运行态已经存在。

### 发送消息

```text
Web
  -> 进入项目工作台时已完成 POST /projects/{projectId}/session
  -> POST {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/messages
  -> agent-dialog 启动 provider run
  -> agent-dialog 写入 replay buffer
  -> Web 直接订阅 agent-dialog stream
  -> Web 渲染 turn
```

control-plane 不提供 message、SSE、interrupt、approval 的运行期代理 API。

### 断线恢复

```text
Web EventSource reconnect
  -> agent-dialog /events/stream 带 Last-Event-ID
  -> agent-dialog 先订阅 live，再 connected snapshot，再 replay，再 live stream
```

如果 replay buffer 已过期，Web 显示“只能恢复实时输出”，并允许通过 transcript API 拉取 provider 原生历史摘要。

如果 Web 直连 `agent-dialog` 的 SSE 建连失败、推流断开或持续报错，Web 不直接创建 sandbox，也不假设只是网络抖动；Web 先回调 `GET /projects/{projectId}/session`，由 control-plane 对 OpenSandbox 执行 inspect 并返回当前运行态。如果旧 sandbox 已不可用，则再由用户动作或创建/恢复流程进入新 sandbox 创建。

## 安全需求

- provider key 只通过环境变量或 Kubernetes Secret 注入 sandbox。
- Java 数据库只保存 `env_fingerprint`，不保存明文 key。
- `agent-dialog` 内部管理 API 使用 `AGENT_DIALOG_TOKEN`。
- 内部 MVP 阶段 Web 访问 `agent-dialog` runtime API 暂不做浏览器 token 鉴权。
- `agent-dialog` 浏览器 API 可先配置开发环境 CORS；正式安全策略后续单独设计。
- SSE、日志和错误消息必须脱敏以下关键字：`OPENAI_API_KEY`、`ANTHROPIC_API_KEY`、`AGENT_DIALOG_TOKEN`、`OPEN_SANDBOX_API_KEY`。
- sandbox 默认 TTL 为 1 小时，后续单独设计存活检测和自动续期方案。
- agent-dialog SSE 连接活跃算项目活跃信号，后续续期方案需要纳入判断。
- 用户重新打开项目时，如果旧 sandbox 仍为 `ready`，继续复用旧 sandbox、旧 workspace 和旧 agent-dialog endpoint。
- 如果旧 sandbox 为 `expired` / `deleted`，或 OpenSandbox `inspect/getInfo` 失败，则创建新 sandbox。
- 如果旧 sandbox 为 `ready`，但 endpoint 不可解析或 `agent-dialog /healthz` 不可用，第一版按 sandbox 不可用处理并创建新 sandbox。
- 创建新 sandbox 失败时，agent session 和 sandbox binding 都保持 `creating`，记录 `last_error`，API 返回失败原因；Web 必须用弹窗或 toast 明确提示用户，不把失败静默吞掉。
- 过期检测触发点包括：打开项目 `GET /projects/{projectId}/session`、创建/恢复 session `POST /projects/{projectId}/session`、文件/预览接口访问前、Web SSE 建连失败或推流断开后回查 control-plane session。
- 创建新 sandbox 前不承诺恢复旧文件现场；workspace snapshot、持久卷或 git checkpoint 后续单独设计。
- 第一版不做多租户强隔离，但数据模型保留项目边界。

## Web 体验需求

第一版页面必须是可操作工作台：

- 左侧：项目列表、当前项目 provider/运行状态。
- 中间：turn-based 对话区。
- 底部：composer，支持发送和停止。
- 右侧：文件、日志/运行状态；预览第一版只展示占位。

对话展示规则：

- 用户输入显示为一条 user turn。
- assistant_delta 聚合成正在生成的文本块。
- reasoning 默认折叠。
- tool_started 创建工具行。
- tool_output 按 `toolCallId` 回填工具结果。
- file_changed 展示文件路径、变更类型和摘要。
- approval_requested 显示批准/拒绝操作。
- error 作为醒目但紧凑的系统行。

预览能力后续待办：

- 第一版不实现真实预览 API 和右侧运行预览。
- 后续再设计端口发现、服务启动命令、预览 URL、刷新/打开 controls 和终端/控制台/输出 tab。

## 错误处理

Java API 错误响应：

```json
{
  "error": {
    "code": "AGENT_DIALOG_UNAVAILABLE",
    "message": "agent-dialog is not reachable"
  }
}
```

核心错误码：

- `PROJECT_NOT_FOUND`
- `AGENT_SESSION_NOT_FOUND`
- `OPEN_SANDBOX_CREATE_FAILED`
- `OPEN_SANDBOX_ENDPOINT_UNAVAILABLE`
- `AGENT_DIALOG_UNAVAILABLE`
- `PROVIDER_NOT_AVAILABLE`
- `PROVIDER_RUN_FAILED`
- `APPROVAL_NOT_FOUND`
- `SESSION_EXPIRED`
- `TRANSCRIPT_UNAVAILABLE`

## 测试与验证需求

第一版必须至少具备：

- Java 单元测试：项目/session/sandbox binding 服务、错误映射、ProjectSessionView 组装。
- Java 集成测试：使用 mock OpenSandbox client 和 mock agent-dialog readiness API。
- agent-dialog 单元测试：session supervisor、replay buffer、event normalization、approval flow。
- agent-dialog provider contract test：CodexProvider 和 ClaudeProvider 用 fake process/fake SDK 验证事件流。
- Web 测试：对话渲染、工具行配对、approval 操作、断线状态。
- Docker 验证：agent-dialog 镜像可启动，`/healthz` 可访问。
- OpenSandbox 验证：Java 能创建 sandbox、解析 agent-dialog endpoint，Web 能直连 agent-dialog 发送消息并接收 SSE。

## 第一版验收标准

1. Java control-plane 能创建 project 和 agent session。
2. Java 通过 OpenSandbox 创建 sandbox，并拿到 `agent-dialog` endpoint。
3. `agent-dialog` 在容器内启动并通过 token 鉴权。
4. Web 发送一条消息后能看到 assistant 流式回复。
5. Codex 或 Claude 至少一个 provider 完成真实 smoke test；另一个 provider 完成 fake provider contract test。
6. 工具事件能按 `toolCallId` 正确配对。
7. 用户能中断运行中的 provider run。
8. approval 请求能从 `agent-dialog -> Web -> agent-dialog` 闭环。
9. Java 数据库不保存完整消息表或事件表。
10. README 登记本设计入口。

## 后续阶段

- 引入完整 `codex_app_server` JSON-RPC 长连接。
- 增加真实部署服务和部署日志。
- 增加 workspace snapshot 和 git commit/checkpoint。
- 增加多 provider 并行评审和交叉验证。
- 增加更完整的 Web 文件 diff、终端和预览控制。
- 增加用户主动重置运行环境入口：kill 旧 sandbox，重新创建项目级 sandbox/session，并在 snapshot 或持久卷完成前明确不承诺恢复旧文件现场。
- 在 OpenSandbox K8s runtime 上做资源限制、egress policy 和 Secret 注入验证。

## 自检

- 本设计以 Java control-plane、OpenSandbox、容器内 agent-dialog、Codex/Claude provider 为基本架构。
- yepanywhere 只作为架构参考，没有照搬远程 relay、移动推送和完整 UI。
- OpenSandbox 负责容器管理，不再自研第一层 K8s Pod 管理。
- 消息和事件以容器内 provider/agent-dialog 为真实来源，Java 只保存路由元数据。
- 第一版验收标准可通过 mock、Docker 和 OpenSandbox smoke test 分层验证。

# Architecture

## Module Role

`agent-dialog` 运行在 sandbox 内，承接 Web 的运行期请求，并把 Codex/Claude/fake provider 的执行过程规范化为项目内统一事件流。

## Folder Tree

```text
src/
├── config.ts              # 端口、host、token、provider 相关配置读取
├── events/                # AgentEvent envelope 与 SSE writer
├── providers/             # Codex、Claude、fake provider adapter
├── routes/                # Fastify HTTP routes
├── security/              # 内部 token 校验
├── sessions/              # session supervisor、process、queue、replay、subscription、state store
└── workspace/             # workspace 路径约束与文件 list/read
```

## Key Components

| Component | Responsibility | Notes |
|---|---|---|
| `server.ts` | 创建 Fastify app 并注册 health/session routes | 被 `index.ts` 启动 |
| `session-routes.ts` | 暴露 session、message、workspace、transcript、approval、interrupt、SSE routes | 只解析请求和调用 supervisor/process |
| `provider-routes.ts` | 暴露 provider catalog route | 返回 provider 状态、模型目录和 capability，不包含密钥 |
| `provider-catalog.ts` | 生成 provider catalog response | 复用 gateway model 配置和 provider registry 默认模型 |
| `SessionSupervisor` | 创建、恢复、查询 `DialogProcess` | 进程内 `Map` 保存当前 session |
| `DialogProcess` | 管理单 session 的状态、queue、provider turn、event append、approval、interrupt | runtime 核心 |
| `MessageQueue` | 排队用户消息 | 当前通过 provider promise chain 串行执行 |
| `ReplayBuffer` | 给 SSE 提供 seq 和 replay | heartbeat 使用 transient event |
| `SessionSubscription` | 建立 SSE subscriber、发送 connected、replay 和 browser takeover | 新浏览器会关闭旧 subscriber |
| `RuntimeStateStore` | 持久化 `.agent-state` 下的 session、history、transcript、process state、approval | 支持 agent-dialog restart 后 restore |
| `ProviderAdapter` | 统一 provider 输入输出接口 | Codex/Claude/fake 均走该接口 |
| `workspace-files.ts` | list/read workspace 文件 | 限制深度、数量、读取大小 |
| `workspace-path.ts` | 解析 workspace root 和相对路径 | 阻止隐藏状态目录和路径逃逸 |

## HTTP Surface

| Route | Purpose |
|---|---|
| `GET /v1/providers` | Web 查询 provider 状态、模型目录和运行期 capability |
| `POST /v1/sessions` | control-plane 创建或恢复 agent-dialog session |
| `GET /v1/sessions/:sessionId` | 查询 session snapshot |
| `PUT /v1/sessions/:sessionId/model` | 切换当前 session 的默认模型 |
| `PUT /v1/sessions/:sessionId/mode` | 切换当前 session 的 permission mode |
| `POST /v1/sessions/:sessionId/messages` | Web 发送用户消息 |
| `POST /v1/sessions/:sessionId/interrupt` | Web 中断当前运行中的 turn |
| `GET /v1/sessions/:sessionId/events/stream` | SSE subscribe、replay、live event |
| `GET /v1/sessions/:sessionId/workspace/files` | 列出 workspace 文件 |
| `GET /v1/sessions/:sessionId/workspace/files/read` | 读取 workspace 文件内容 |
| `GET /v1/sessions/:sessionId/transcript` | 读取持久化 transcript |
| `POST /v1/sessions/:sessionId/approvals/:approvalId` | resolved approval |

## Runtime State

`RuntimeStateStore` 在 `stateRoot` 下维护：

```text
<stateRoot>/
├── session.json
├── runtime-defaults.json
├── browser-lease.json
├── process-state.json
├── history-inputs.json
├── transcript-index.json
├── transcript-events.jsonl
├── pending-approvals.json
├── codex/
├── claude/
└── yep/
```

## Boundaries

- routes 层只做 Zod 入参校验、错误码映射和核心对象调用。
- provider catalog 是 `agent-dialog` 直连浏览器 API，control-plane 不代理。
- `SessionSupervisor` 决定 create/restore，不直接处理 HTTP。
- `DialogProcess` 决定 turn 生命周期、状态落盘、事件持久化和 approval 状态。
- provider adapter 负责把 provider 私有输出转换成统一 `AgentEvent`。
- workspace helper 只读 workspace 文件，不做写入和部署。
- control-plane 只调用 `POST /v1/sessions` 创建/恢复 session，不代理消息、SSE、文件、transcript 或 approval。

## Constraints

- `runnerMode` 当前只应是 `codex_app_server`、`claude_sdk`、`fake`。
- `AgentEvent.seq` 由 `ReplayBuffer` 分配，外部 provider 不直接指定。
- `heartbeat` 不写入 transcript。
- pending approval 会驱动 `processState=waiting_approval`。
- permission mode 切换会发独立 `mode-change` 事件，同时保留 `status.permissionMode` 兼容字段。
- `externalSessionId` 从 provider 事件 payload 捕获并持久化，供后续恢复使用。
- `AGENT_DIALOG_TOKEN` 只在 `POST /v1/sessions` 校验 control-plane 内部请求；fake 本地测试链路必须保持为空，因为浏览器 runtime API 当前仍依赖 control-plane 返回的 `authMode=none`。

# Java Agent Session Control Plane 设计

更新时间：2026-04-30

## 背景

`apps/agent-bridge` 已经可以在本地或容器内管理 Codex/Claude 会话，并通过 SSE 输出 bridge event。本阶段把 Java control-plane 接到新 no-task 主链路：新增 `agent_sessions` 元数据、OpenSandbox lifecycle client、AgentBridge client 和浏览器 SSE proxy。

本阶段不改 Web 主界面，不删除旧 task 代码，只新增并验证 no-task API，避免一次性牵动旧工作台。

## 设计目标

1. 新增 `vw_agent_sessions`，只保存路由和恢复元数据，不保存 agent messages/events。
2. 新增 Java API：
   - `POST /projects/{projectId}/agent-sessions`
   - `GET /projects/{projectId}/agent-sessions`
   - `GET /agent-sessions/{agentSessionId}`
   - `POST /agent-sessions/{agentSessionId}/messages`
   - `GET /agent-sessions/{agentSessionId}/events/stream`
3. Java control-plane 可以在两种模式下创建会话：
   - 本地开发模式：直接使用 `AGENT_BRIDGE_BASE_URL` 指向本机 `agent-bridge`。
   - OpenSandbox 模式：调用 OpenSandbox 创建 sandbox，再解析 `agent-bridge` 暴露端口。
4. SSE proxy 只转发 bridge event，不落库。
5. 密钥只来自 `.env` / 环境变量，不写入数据库和日志。

## 核心数据

`vw_agent_sessions` 字段：

| 字段 | 作用 |
|---|---|
| `agent_session_id` | 本系统会话 ID，前端使用 |
| `project_id` | 归属项目 |
| `provider` | `codex` 或 `claude` |
| `runner_mode` | `codex_exec_resume`、`codex_app_server` 或 `claude_sdk` |
| `sandbox_id` | OpenSandbox sandbox id；本地模式为空 |
| `bridge_session_id` | 容器内或本地 `agent-bridge` session id |
| `bridge_base_url` | control-plane 访问 bridge 的 base URL |
| `bridge_port` | bridge 容器端口，默认 `8787` |
| `workspace_path` | 容器内工作目录，默认 `/workspace`；本地模式可指向仓库根目录 |
| `external_session_id` | Codex/Claude 自己的 session/thread id，可后续由 bridge event 更新 |
| `sandbox_status` | `local`、`creating`、`ready`、`expired`、`deleted`、`failed` |
| `session_status` | `ready`、`running`、`disconnected`、`failed`、`terminated` |
| `expires_at` | sandbox 过期时间，本地模式为空 |
| `last_active_at` | 最近创建、发消息或连接时间 |
| `env_fingerprint` | 环境摘要，MVP 用配置来源摘要，不包含密钥明文 |

## OpenSandbox Client

参考 OpenSandbox 官方生命周期 API：

- `POST /v1/sandboxes` 创建 sandbox。
- `GET /v1/sandboxes/{sandboxId}` 查询状态。
- `GET /v1/sandboxes/{sandboxId}/endpoints/{port}` 获取某个容器端口的外部访问地址。
- 鉴权 header：`OPEN-SANDBOX-API-KEY`。

MVP 创建请求使用：

```json
{
  "image": { "uri": "vibe-work/agent-bridge:local" },
  "timeout": 3600,
  "resourceLimits": { "cpu": "500m", "memory": "1Gi" },
  "entrypoint": ["node", "apps/agent-bridge/dist/index.js"],
  "env": {
    "AGENT_BRIDGE_HOST": "0.0.0.0",
    "AGENT_BRIDGE_PORT": "8787",
    "AGENT_BRIDGE_WORKSPACE_PATH": "/workspace",
    "OPENAI_API_KEY": "来自环境变量",
    "OPENAI_BASE_URL": "来自环境变量",
    "OPENAI_MODEL": "来自环境变量"
  },
  "metadata": {
    "projectId": "project_xxx",
    "agentSessionId": "agent_session_xxx"
  }
}
```

实现上不引入官方 Java SDK，先用 JDK `HttpClient` 做轻量 REST client，便于本地测试和替换。

## AgentBridge Client

Java client 调用 `agent-bridge` 内部 API：

- `POST /v1/sessions` 创建 bridge session。
- `GET /v1/sessions/{bridgeSessionId}` 读取状态。
- `POST /v1/sessions/{bridgeSessionId}/messages` 发送消息。
- `GET /v1/sessions/{bridgeSessionId}/events/stream` 打开 SSE。

如果配置了 `AGENT_BRIDGE_TOKEN`，Java 通过 `X-Agent-Bridge-Token` 发送。SSE proxy 直接逐行读取 bridge SSE，把 `event:`、`id:` 和 `data:` 重建为 Spring `SseEmitter` 事件。

## API 行为

### 创建会话

`POST /projects/{projectId}/agent-sessions`

请求：

```json
{
  "provider": "codex",
  "runnerMode": "codex_exec_resume",
  "workspacePath": "/workspace"
}
```

响应：

```json
{
  "agentSession": {
    "agentSessionId": "agent_session_xxx",
    "projectId": "project_xxx",
    "provider": "codex",
    "runnerMode": "codex_exec_resume",
    "sessionStatus": "ready",
    "sandboxStatus": "local",
    "bridgeSessionId": "..."
  }
}
```

### 发送消息

`POST /agent-sessions/{agentSessionId}/messages`

请求：

```json
{ "messageId": "manual-1", "text": "Say hello" }
```

响应：

```json
{ "accepted": true, "runId": "run-manual-1", "agentSession": { ... } }
```

### SSE proxy

`GET /agent-sessions/{agentSessionId}/events/stream`

control-plane 不修改 bridge event data，只转发事件名、id 和 data。连接成功时更新 `last_active_at`；断开时关闭上游 HTTP stream。

## 非目标

- 不新增 `agent_messages` 和 `agent_events` 表。
- 不把 Codex/Claude transcript 复制到 PostgreSQL。
- 不在本阶段替换 Web 主界面。
- 不删除旧 task API。
- 不实现 OpenSandbox 文件、日志、预览代理；这些留到 Java API 打通后继续做。

## 验证

- Java 单元测试覆盖 `AgentBridgeClient`、`OpenSandboxClient`、`AgentSessionService`、`AgentSessionController`。
- 本地 smoke：启动 `agent-bridge` 后，通过 control-plane 创建 agent session、发送消息、订阅 SSE。
- 如果没有 OpenSandbox server，本阶段记录为未执行真实 OpenSandbox smoke；本地 bridge 模式必须通过。

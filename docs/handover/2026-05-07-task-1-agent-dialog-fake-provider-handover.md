# Task 1 Handover：agent-dialog fake provider

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 当前状态

`apps/agent-dialog` 已具备独立本地运行能力，可以作为后续 control-plane fake sandbox 阶段的本地 agent-dialog endpoint。

启动：

```bash
pnpm --dir apps/agent-dialog install
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

健康检查：

```bash
curl -s http://127.0.0.1:8787/healthz
```

创建 session：

```bash
curl -s -X POST http://127.0.0.1:8787/v1/sessions \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_demo","agentSessionId":"as_demo","provider":"codex","runnerMode":"codex_app_server","workspacePath":"/tmp/project_demo"}'
```

消息和 SSE：

```bash
curl -N "http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/events/stream?browserClientId=browser_demo"

curl -s -X POST "http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/messages" \
  -H 'content-type: application/json' \
  -d '{"messageId":"msg_demo","text":"hello"}'
```

## 对后续 Task 2 的接口假设

control-plane fake sandbox 阶段可以先把 `agentDialogBaseUrl` 固定为：

```text
http://127.0.0.1:8787
```

进入项目工作台时，control-plane 调用 agent-dialog：

```text
POST /v1/sessions
```

并把返回的 `agentDialogSessionId`、`agentDialogBaseUrl`、`browserClientId` 返回给 Web。

Web 运行期消息和 SSE 直接访问 agent-dialog：

```text
POST /v1/sessions/{agentDialogSessionId}/messages
GET  /v1/sessions/{agentDialogSessionId}/events/stream?browserClientId=...
```

## 已知后续补充

- 接入真实 Codex/Claude provider 前，需要扩展 `ProviderAdapter` 的 capability、interrupt、approval contract。
- 后续 control-plane 需要定义 project/session/sandbox 状态机，并在 agent-dialog 不可用时把 sandbox 视为不可用。
- `browser_takeover` 当前只断开旧 SSE，不主动 interrupt provider run，符合当前设计。

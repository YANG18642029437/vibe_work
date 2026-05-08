# Task 6 Codex/Claude provider 最小真实链路交接说明

> 2026-05-08 协议更新：本文件示例已切到 yepanywhere 硬切后的新协议（`input + overrides + client`、`assistant.delta` 等）。

## 本地启动

本地只测 `agent-dialog` provider 时：

```bash
CODEX_BINARY=/opt/homebrew/bin/codex \
CODEX_SANDBOX_MODE=read-only \
CLAUDE_PERMISSION_MODE=dontAsk \
AGENT_DIALOG_HOST=127.0.0.1 \
AGENT_DIALOG_PORT=8789 \
pnpm --dir apps/agent-dialog dev
```

Web 也临时连接宿主机本地 `agent-dialog` 时，control-plane 仍用 fake sandbox，但 Web 必须覆盖 workspace 根目录，避免把容器路径 `/workspace/projects/<projectId>` 传给宿主机 provider：

```bash
CONTROL_PLANE_PORT=8080 \
VIBE_WORK_FAKE_SANDBOX=true \
AGENT_DIALOG_BASE_URL=http://127.0.0.1:8789 \
VIBE_WORK_SKIP_AGENT_DIALOG_SESSION=false \
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run

VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects \
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

说明：

- OpenSandbox 容器内正式 workspace 仍是 `/workspace/projects/<projectId>`。
- `VITE_AGENT_WORKSPACE_ROOT` 只用于本地 Web + 宿主机 agent-dialog 调试。
- agent-dialog provider 启动前会确保 `workspacePath` 目录存在。

## Codex 验收

```bash
mkdir -p /tmp/vibe-work-codex-local-debug

SESSION_JSON=$(curl -sS -X POST http://127.0.0.1:8789/v1/sessions \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_local_codex","agentSessionId":"as_local_codex","provider":"codex","runnerMode":"codex_app_server","workspacePath":"/tmp/vibe-work-codex-local-debug"}')

SESSION_ID=$(SESSION_JSON="$SESSION_JSON" node -e 'const data = JSON.parse(process.env.SESSION_JSON); console.log(data.agentDialogSessionId)')

curl -sS -X POST "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/messages" \
  -H 'content-type: application/json' \
  -d '{"messageId":"msg_local_codex","input":{"text":"只回复 OK，不要其他内容。","attachments":[]},"client":{"browserClientId":"browser_local_codex"}}'

curl -sS -N --max-time 120 \
  "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/events/stream?browserClientId=browser_local_codex"
```

预期看到：

```text
event: assistant.delta
data: ... "text":"OK" ...

event: assistant.message
data: ... "text":"OK" ...

event: turn.completed
```

## Claude 验收

```bash
mkdir -p /tmp/vibe-work-claude-local-debug

SESSION_JSON=$(curl -sS -X POST http://127.0.0.1:8789/v1/sessions \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_local_claude","agentSessionId":"as_local_claude","provider":"claude","runnerMode":"claude_sdk","workspacePath":"/tmp/vibe-work-claude-local-debug"}')

SESSION_ID=$(SESSION_JSON="$SESSION_JSON" node -e 'const data = JSON.parse(process.env.SESSION_JSON); console.log(data.agentDialogSessionId)')

curl -sS -X POST "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/messages" \
  -H 'content-type: application/json' \
  -d '{"messageId":"msg_local_claude","input":{"text":"只回复 OK，不要其他内容。","attachments":[]},"client":{"browserClientId":"browser_local_claude"}}'

curl -sS -N --max-time 120 \
  "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/events/stream?browserClientId=browser_local_claude"
```

预期看到：

```text
event: assistant.delta
data: ... "text":"OK" ...

event: assistant.message
data: ... "text":"OK","externalSessionId":"..." ...

event: turn.completed
```

## 排查提示

- 如果 Codex 报 `unexpected argument '--ask-for-approval'`，说明运行的不是本阶段代码；当前实现已经移除该参数。
- 如果 Codex 本地 smoke 触发插件 403 警告，只要最终 `item.completed` 正常返回即可；该警告来自 Codex 插件缓存预热，不是 agent-dialog provider 参数错误。
- 如果 Claude provider 报 zod peer dependency 或类型错误，确认 `apps/agent-dialog/package.json` 使用 `zod@4.4.3`。
- 如果 Claude 卡在权限确认，先用 `CLAUDE_PERMISSION_MODE=dontAsk` 做 smoke；approval 交互留给后续阶段。
- 如果 Web 页面发送消息后立刻 `failed/reconnecting`，优先查看 agent-dialog SSE replay 中的 `error` 事件。常见原因是 Web 传入了容器路径 `/workspace/projects/<projectId>`，但 provider 实际在宿主机运行；本地 Web 调试时需要设置 `VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects`。
- 当前 Docker 镜像不作为 provider 日常调试内循环；本地 provider 通过后，再进入镜像重建和 OpenSandbox smoke。

## 下一步建议

- 将本地 provider smoke 接入 Web 工作台，验证浏览器真实消息不再来自 fake provider。
- 增强 Web `AgentDialogPanel`：等待提示、真实错误展示、上下文空间、模型选择、技能选择、approval 占位和工具/文件事件卡片。
- 按本地通过后的顺序，重建 `agent-dialog-code-interpreter` 镜像并补 OpenSandbox smoke。
- 设计并实现 interrupt、approval、resume 三个控制命令能力。

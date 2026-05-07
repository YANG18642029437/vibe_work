# Task 6 Codex/Claude provider 最小真实链路交接说明

## 本地启动

```bash
CODEX_BINARY=/opt/homebrew/bin/codex \
CODEX_SANDBOX_MODE=read-only \
CLAUDE_PERMISSION_MODE=dontAsk \
AGENT_DIALOG_HOST=127.0.0.1 \
AGENT_DIALOG_PORT=8789 \
pnpm --dir apps/agent-dialog dev
```

## Codex 验收

```bash
mkdir -p /tmp/vibe-work-codex-local-debug

SESSION_JSON=$(curl -sS -X POST http://127.0.0.1:8789/v1/sessions \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_local_codex","agentSessionId":"as_local_codex","provider":"codex","runnerMode":"codex_exec","workspacePath":"/tmp/vibe-work-codex-local-debug"}')

SESSION_ID=$(SESSION_JSON="$SESSION_JSON" node -e 'const data = JSON.parse(process.env.SESSION_JSON); console.log(data.agentDialogSessionId)')

curl -sS -X POST "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/messages" \
  -H 'content-type: application/json' \
  -d '{"messageId":"msg_local_codex","text":"只回复 OK，不要其他内容。"}'

curl -sS -N --max-time 120 \
  "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/events/stream?browserClientId=browser_local_codex"
```

预期看到：

```text
event: assistant_delta
data: ... "text":"OK" ...

event: assistant_message
data: ... "text":"OK" ...

event: complete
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
  -d '{"messageId":"msg_local_claude","text":"只回复 OK，不要其他内容。"}'

curl -sS -N --max-time 120 \
  "http://127.0.0.1:8789/v1/sessions/${SESSION_ID}/events/stream?browserClientId=browser_local_claude"
```

预期看到：

```text
event: assistant_delta
data: ... "text":"OK" ...

event: assistant_message
data: ... "text":"OK","externalSessionId":"..." ...

event: complete
```

## 排查提示

- 如果 Codex 报 `unexpected argument '--ask-for-approval'`，说明运行的不是本阶段代码；当前实现已经移除该参数。
- 如果 Codex 本地 smoke 触发插件 403 警告，只要最终 `item.completed` 正常返回即可；该警告来自 Codex 插件缓存预热，不是 agent-dialog provider 参数错误。
- 如果 Claude provider 报 zod peer dependency 或类型错误，确认 `apps/agent-dialog/package.json` 使用 `zod@4.4.3`。
- 如果 Claude 卡在权限确认，先用 `CLAUDE_PERMISSION_MODE=dontAsk` 做 smoke；approval 交互留给后续阶段。
- 当前 Docker 镜像不作为 provider 日常调试内循环；本地 provider 通过后，再进入镜像重建和 OpenSandbox smoke。

## 下一步建议

- 将本地 provider smoke 接入 Web 工作台，验证浏览器真实消息不再来自 fake provider。
- 按本地通过后的顺序，重建 `agent-dialog-code-interpreter` 镜像并补 OpenSandbox smoke。
- 设计并实现 interrupt、approval、resume 三个控制命令能力。

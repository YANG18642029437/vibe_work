# Task 4 单项目单浏览器接管交接说明

## 本地启动顺序

终端 A：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

终端 B：

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

终端 C：

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

## 人工验收路径

1. 打开 `http://127.0.0.1:5173`。
2. 新建一个项目。
3. 打开项目工作台，等待左栏显示 `已连接`。
4. 复制当前项目 URL。
5. 在第二个浏览器 tab 打开同一个 URL。
6. 第二个 tab 应正常连接。
7. 第一个 tab 应显示“该项目已在另一个浏览器中打开”，并禁用 composer。

## 排查提示

- 如果浏览器控制台出现 CORS 错误，先检查 `agent-dialog` 是否已包含本阶段的 SSE CORS 修复。
- 如果 SSE 返回 `SESSION_NOT_FOUND`，通常是 `agent-dialog` 重启后旧内存 session 丢失；当前 MVP 需要重新创建项目或重启 control-plane 后重新走项目创建流程。
- 当前看到的 agent 回复仍然是 fake provider，不是真实 Codex/Claude。

## 下一步建议

- 进入 Task 5：接入 OpenSandbox official Java/Kotlin SDK。
- 在 Task 5 或 Task 7 补一个本地一键 smoke，覆盖项目创建、session 创建、SSE 连接、消息发送和浏览器接管。
- 在后续恢复逻辑中处理 `agent-dialog SESSION_NOT_FOUND`：control-plane inspect 到 agent-dialog 不可用或 session 丢失时，应重新创建项目级 agent-dialog session。

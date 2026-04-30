# Java Agent Session Control Plane Handover

日期：2026-04-30  
分支：`codex/open-sandbox-replacement`

## 当前完成状态

1. Java control-plane 已接入 `agent-bridge`：
   - `agent session` 元数据表、service、controller、SSE proxy 已完成。
2. 本地链路已验证：
   - `project -> agent session -> message -> SSE complete`
3. `agent-bridge` 已支持本机 Codex 命令显式配置：
   - `AGENT_BRIDGE_CODEX_COMMAND`
4. 当前前端尚未改造到新 API。

## 当前运行中的本地进程

1. `agent-bridge`
   - 端口：`127.0.0.1:18787`
   - 启动参数：
     - `AGENT_BRIDGE_PORT=18787`
     - `AGENT_BRIDGE_HOST=127.0.0.1`
     - `AGENT_BRIDGE_WORKSPACE_PATH=/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
     - `AGENT_BRIDGE_CODEX_COMMAND=/opt/homebrew/bin/codex`
2. `control-plane-app`
   - 端口：`127.0.0.1:8337`
   - 由 `bash ./scripts/start-control-plane-java.sh` 启动

## 关键文件

1. Java：
   - `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/AgentSessionController.java`
   - `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/AgentSessionServiceImpl.java`
   - `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AgentBridgeClient.java`
   - `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/OpenSandboxClient.java`
   - `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V3__add_agent_sessions.sql`
2. bridge：
   - `apps/agent-bridge/src/config.ts`
   - `apps/agent-bridge/src/providers/codex-exec-provider.ts`

## 已验证命令

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm run test:agent-bridge
bash ./scripts/with-env.sh pnpm run build:agent-bridge
```

## 本地 smoke 命令示意

```bash
curl -X POST http://127.0.0.1:8337/projects \
  -H 'content-type: application/json' \
  -d '{"name":"Agent Session Smoke","type":"agent","prompt":"smoke"}'

curl -X POST http://127.0.0.1:8337/projects/<projectId>/agent-sessions \
  -H 'content-type: application/json' \
  -d '{"provider":"codex"}'

curl -N http://127.0.0.1:8337/agent-sessions/<agentSessionId>/events/stream

curl -X POST http://127.0.0.1:8337/agent-sessions/<agentSessionId>/messages \
  -H 'content-type: application/json' \
  -d '{"messageId":"manual-1","text":"Say hello in one short sentence."}'
```

## 下一步建议

1. Web 改造：
   - 删除 task UI 主入口
   - 新增 `agent session` 列表和当前会话面板
   - 把 SSE 渲染改成 `BridgeEvent` 友好视图
2. OpenSandbox 远端联调：
   - 用真实 server 跑 `OPEN_SANDBOX_ENABLED=true`
   - 验证 sandbox endpoint / `use_server_proxy=true`
3. 清理旧现场前注意：
   - 如果重新启动本地 `agent-bridge`，本机模式建议继续带上 `AGENT_BRIDGE_CODEX_COMMAND=/opt/homebrew/bin/codex`

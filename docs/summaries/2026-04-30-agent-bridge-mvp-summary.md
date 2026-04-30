# Agent Bridge MVP 实现总结

更新时间：2026-04-30

## 范围

本次实现 `apps/agent-bridge` 第一版本地 MVP，用于支撑后续 OpenSandbox 容器内 Codex/Claude agent session。Java control-plane 和 Web 主链路尚未接入。

## 已实现

- 新增 `@vibe-work/agent-bridge` TypeScript 包。
- 新增 Fastify 服务入口和 `/healthz`。
- 新增 session API：
  - `POST /v1/sessions`
  - `GET /v1/sessions/{bridgeSessionId}`
  - `POST /v1/sessions/{bridgeSessionId}/messages`
  - `GET /v1/sessions/{bridgeSessionId}/events/stream`
  - `POST /v1/sessions/{bridgeSessionId}/interrupt`
- 新增 `BridgeEvent` 契约，包含 `user_message`、`assistant_message`、`assistant_delta`、`reasoning`、`tool_started`、`tool_output`、`file_changed`、`error`、`complete` 等事件。
- SSE 使用 `{ seq, event }` payload，并将 `seq` 写入 SSE `id`。
- 新增 `ReplayBuffer`、`MessageQueue`、`BridgeSession`、`SessionSupervisor`。
- 新增 Codex exec/resume provider：
  - 首轮使用 `codex exec --json --skip-git-repo-check <prompt>`。
  - 后续使用 `codex exec resume --json --skip-git-repo-check <sessionId> <prompt>`。
  - 工作目录通过 `child_process.spawn({ cwd: "/workspace" })` 控制，不给 resume 传 `-C/--cd`。
- 新增 Claude SDK provider 最小通道：
  - 使用 `query({ prompt: generator, options })`。
  - 支持 `resume`、`cwd`、`model`、`includePartialMessages`。
- 新增 OpenSandbox 容器 Dockerfile 和本地 smoke 脚本。

## 验证

已执行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build
bash ./examples/opensandbox-agent-bridge-smoke.sh
docker build -f deploy/opensandbox/agent-bridge.Dockerfile -t vibe-work/agent-bridge:local .
docker run --rm -d --name vibe-agent-bridge-smoke -p 18788:8787 -e AGENT_BRIDGE_HOST=0.0.0.0 -e AGENT_BRIDGE_WORKSPACE_PATH=/workspace vibe-work/agent-bridge:local
```

结果：

- agent-bridge 测试通过：16 个测试全部通过。
- agent-bridge TypeScript build 通过。
- 本地 smoke 默认模式通过：服务启动、health OK、session 创建 OK。
- Docker 镜像构建通过。
- Docker 容器运行 smoke 通过：容器启动、health OK、session 创建 OK。

## 未完成

- Java control-plane 尚未新增 `agent_sessions` 表、OpenSandbox client、AgentSessionController 和 SSE proxy。
- Web 尚未切换到 `AgentConversationView`。
- Codex app-server provider 还未实现。
- OpenSandbox server 真实 sandbox smoke 未执行；本阶段先完成 Docker 镜像与容器运行级验证，下一阶段接入 OpenSandbox lifecycle 后再验证 sandbox 内启动和端口暴露。
- 真实 Codex 消息流需要 `REAL_CODEX_SMOKE=true` 和 `OPENAI_API_KEY`。

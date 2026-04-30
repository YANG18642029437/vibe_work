# Agent Bridge MVP Handover

更新时间：2026-04-30

## 当前状态

当前分支：`codex/open-sandbox-replacement`

已完成 `apps/agent-bridge` 本地 MVP：包骨架、事件契约、session supervisor、HTTP API、SSE replay/live、Codex exec provider、Claude SDK provider、Dockerfile、smoke 脚本。

## 下一步建议

1. 按计划 Task 8/9 接 Java control-plane：新增 `vw_agent_sessions`、`AgentBridgeClient`、`AgentSessionController` 和 SSE proxy。
2. 按计划 Task 10 接 Web：新增 `agent-render-items.ts` 和 `AgentConversationView`，替换 `ConversationEventCard` 主 UI。
3. 做 OpenSandbox 真实容器 smoke：构建 `deploy/opensandbox/agent-bridge.Dockerfile`，在 sandbox 内启动 bridge，再跑 Codex 消息流。
4. 再补 Codex app-server provider。

## 常用命令

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge build
bash ./examples/opensandbox-agent-bridge-smoke.sh
docker build -f deploy/opensandbox/agent-bridge.Dockerfile -t vibe-work/agent-bridge:local .
REAL_CODEX_SMOKE=true bash ./examples/opensandbox-agent-bridge-smoke.sh
```

## 注意事项

- `codex exec resume` 不支持 `-C/--cd`，必须通过 `child_process.spawn` 的 `cwd` 设置工作目录。
- 前端去重依赖 SSE `id` 和 data 中的 `seq`。
- `tool_output` 是结构化 `result`，不要退回纯字符串。
- bridge 内部 API 支持 `AGENT_BRIDGE_TOKEN`，后续 control-plane 接入时应启用。

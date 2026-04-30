# Java Agent Session Control Plane 总结

日期：2026-04-30

## 本阶段目标

把 `apps/agent-bridge` 接入 Java control-plane，新增 no-task agent session 元数据、OpenSandbox/Bridge client、消息发送接口和 SSE proxy，为后续 Web 工作台改造提供后端闭环。

## 已完成

1. 新增 `vw_agent_sessions` 元数据表：
   - Flyway `V3__add_agent_sessions.sql`
   - `AgentSessionEntity`
   - `AgentSessionMapper`
2. Java control-plane 已新增 no-task API：
   - `POST /projects/{projectId}/agent-sessions`
   - `GET /projects/{projectId}/agent-sessions`
   - `GET /agent-sessions/{agentSessionId}`
   - `POST /agent-sessions/{agentSessionId}/messages`
   - `GET /agent-sessions/{agentSessionId}/events/stream`
3. 新增轻量 REST client：
   - `AgentBridgeClient`
   - `OpenSandboxClient`
   - `HttpClientSupport` 已补 `GET` 与 streaming 支持
4. 新增 `AgentSessionService`：
   - 本地模式直接连 `AGENT_BRIDGE_BASE_URL`
   - OpenSandbox 模式支持创建 sandbox、等待 `Running`、解析 bridge endpoint
   - 不保存 `agent_messages` / `agent_events`
5. 本地模式已修正 workspace 选择：
   - 当请求未显式传 `workspacePath` 时，Java 不再强塞 `/workspace`
   - 改为让本地 `agent-bridge` 使用它自己的 `workspacePath`
6. `agent-bridge` 已补本机 Codex 命令路径配置：
   - 新增 `AGENT_BRIDGE_CODEX_COMMAND`
   - `CodexExecProvider` 可显式指定 `codex` 可执行文件

## 验证记录

已执行：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm run test:agent-bridge
bash ./scripts/with-env.sh pnpm run build:agent-bridge
```

结果：

- `control-plane-java`：21 tests 通过，构建通过。
- `agent-bridge`：21 tests 通过，构建通过。

本地真实链路 smoke：

1. 启动 `agent-bridge`
   - `AGENT_BRIDGE_PORT=18787`
   - `AGENT_BRIDGE_HOST=127.0.0.1`
   - `AGENT_BRIDGE_WORKSPACE_PATH=/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
   - `AGENT_BRIDGE_CODEX_COMMAND=/opt/homebrew/bin/codex`
2. 启动 `control-plane-app`（`8337`）。
3. 通过 HTTP 创建项目、创建 agent session、发送消息、订阅 SSE。
4. 验证结果：
   - `POST /projects/{id}/agent-sessions` 成功返回 `agentSessionId`
   - `POST /agent-sessions/{id}/messages` 成功返回 `accepted=true`
   - SSE 成功收到 `connected`、`session_started`、`user_message`、`run_started`、`complete`
   - 本地模式保存的 `workspacePath` 已是仓库真实路径，不再是错误的 `/workspace`

## 关键问题与修复

1. 本地联调初次失败不是 Java API 问题，而是旧 `agent-bridge` 进程占端口但对 `/healthz` 无响应，已通过重启 bridge 复现并确认。
2. 第二次联调失败根因：
   - `spawn codex ENOENT`
   - 实际不是 `codex` 命令缺失，而是 Java 本地模式把 bridge session `cwd` 误传成 `/workspace`
   - 修复后本地模式默认复用 bridge 自己的 `workspacePath`
3. 为便于本机 Codex CLI 启动，又补了 `AGENT_BRIDGE_CODEX_COMMAND`

## 当前边界

1. Web 前端还没有切到新 `agent session` API，当前只完成 Java + bridge 主链路。
2. OpenSandbox 模式已实现 Java 代码路径，但本轮没有连真实 OpenSandbox server 做远端 smoke。
3. Codex CLI 本地 smoke 能走通 session / SSE / complete，但这轮样例 prompt 没有观察到 `assistant_message` 事件，后续前端接入前建议再用更长 prompt 做一次展示层验证。

## 本阶段新增文档

- 设计：`docs/superpowers/specs/2026-04-30-java-agent-session-control-plane-design.md`
- 计划：`docs/superpowers/plans/2026-04-30-java-agent-session-control-plane.md`
- 总结：当前文档

## 下一步建议

1. Web 工作台改成 `project -> agent session -> SSE` 对话流。
2. 补一轮真实 OpenSandbox server smoke，验证 `create sandbox -> get endpoint -> bridge session`。
3. 在前端对话层补 `BridgeEvent` 友好的 turn 渲染，而不是沿用旧 task conversation UI。

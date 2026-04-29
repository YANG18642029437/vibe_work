# pi-agent

`apps/pi-agent` 是 `vibe_work` 的独立 AI planning 服务。第一阶段只提供 headless API，让 Java control-plane 通过领域接口获取 planning，避免 Java 直接持有 provider key、prompt 和模型协议。

## API

- `GET /healthz`
- `POST /v1/planning/build`

`/v1/planning/build` 的响应会包含结构化 `codeReferences`（如 `index.html`、`src/main.ts`），供 Java control-plane 写入 `code_reference` 对话事件。

响应还会包含 `runtime` 元数据，用于保留 coding-agent 风格的内部装配证据：

- `runtime.sessionId` / `runtime.sessionKey`
- `runtime.resources`
- `runtime.tools`
- `runtime.events`

## coding-agent runtime 对齐

`apps/pi-agent` 参考 `pi-mono/packages/coding-agent` 的边界进行小闭环拆分：

- `src/core/agent-session.ts`：单 session 生命周期对象，负责 turn 开始/结束、planning 输入构建与 runtime event 汇总。
- `src/core/agent-session-runtime.ts`：runtime 编排层，负责 `sessionKey -> AgentSession` 映射与 `runPlanning` 生命周期驱动。
- `src/core/sdk.ts`：工厂层，统一装配 runtime 依赖。
- `src/core/resource-loader.ts`：加载 `pi-resources/SYSTEM.md`，后续扩展 prompts/skills/extensions。
- `src/core/tool-registry.ts`：暴露 coding-agent 风格工具集合 metadata（`read/grep/find/ls/bash/write`）。
- `src/core/event-bus.ts`：收集 runtime events。
- `src/sessions/session-manager.ts`：写入 pi-style JSONL session header 与 entry tree。

`/v1/planning/build` 的 runtime events 已包含：

- `session_start`
- `resource_loaded`
- `tool_registry_ready`
- `turn_start`
- `planning_result`
- `turn_end`

## 本地运行

```bash
bash ../../scripts/with-env.sh pnpm --filter @vibe-work/pi-agent dev
```

默认端口：`8357`。

## 配置

优先从仓库根目录 `.env` 读取：

- `PI_AGENT_PORT`
- `PI_AGENT_MODE`
- `PI_AGENT_PROVIDER`
- `PI_AGENT_MODEL`
- `PI_AGENT_API_BASE_URL`
- `PI_AGENT_API_KEY`
- `PI_AGENT_TIMEOUT_MS`
- `PI_AGENT_DIR`
- `PI_AGENT_RESOURCE_DIR`
- `PI_AGENT_TRANSCRIPT_DIR`

`PI_AGENT_API_KEY` 只允许进入本地 `.env` 或运行环境变量，不提交到 Git。

## Session Transcript

- `POST /v1/planning/build` 支持可选 `sessionKey`。
- 每次 planning 会按 `sessionKey` 追加到 pi-style JSONL session transcript：
  - 默认目录：`.pi-bot/sessions/transcripts`
  - 可配置：`PI_AGENT_TRANSCRIPT_DIR`
  - 首行是 `type=session` header，后续写入 `message` 与 `custom/planning_result` entries。

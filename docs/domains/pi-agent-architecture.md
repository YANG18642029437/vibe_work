# pi-agent 架构

## 定位

本主题合并 `apps/pi-agent` 独立服务接入、结构化 code reference、session/transcript、coding-agent bootstrap 和 AgentSessionRuntime 重构。它定义 AI 相关能力如何从 Java 项目抽离出来。

## 边界

- Java control-plane 不直接持有 provider key，不扩展复杂 prompt/provider/session 逻辑。
- `apps/pi-agent` 负责 provider 调用、prompt/schema/fallback、session、transcript、resource、tool、runtime events。
- Java 通过 `PI_AGENT_BASE_URL` 调用 `POST /v1/planning/build`，并保留 rule-based fallback。
- 不建议直接用 `pi-mono` 脚手架整体替换 `apps/pi-agent`；应保留服务壳并渐进替换内部 runtime。

## API

- `GET /healthz`
- `POST /v1/planning/build`

planning 响应包含：

- `strategy`
- `command`
- `codeReferences`
- `sessionKey`
- `runtime` metadata

## pi-mono 对齐

长期参考 `https://github.com/badlogic/pi-mono`，但只转化为本项目可验证的小闭环：

- `pi-ai`：provider 抽象和模型调用。
- `pi-agent-core`：session、message、resource、tool、event 的核心抽象。
- `pi-coding-agent`：AgentSession / AgentSessionRuntime / coding workflow。
- resource loader：加载 `pi-resources/SYSTEM.md` 等上下文。
- tool registry：声明可用工具边界。
- transcript：JSONL 记录 session 和 planning result。
- runtime events：`session_start`、`resource_loaded`、`tool_registry_ready`、`turn_start`、`planning_result`、`turn_end`。

## 当前能力

- 支持 rule-based / mock / OpenAI-compatible provider fallback。
- 支持 `sessionKey`，默认按 project/task 生成稳定追踪键。
- 支持 JSONL transcript，默认 `.pi-bot/sessions/transcripts`。
- 支持结构化 `codeReferences`，Java conversation events 优先使用 pi-agent 返回引用。
- 已从早期 `CodingAgentHost` 进一步重构到 `AgentSessionRuntime`。
- 已显式收敛 sandbox-aware 工具边界：read/write/bash/logs 的执行语义对齐 task API，而非 pi-agent 本机。
- 已引入 `@mariozechner/pi-ai`、`@mariozechner/pi-agent-core`、`@mariozechner/pi-coding-agent` 作为后续内核替换依赖基础。

## 当前边界

- 目前是 headless planning service，不是完整 IDE Dashboard。
- tool registry 已有边界，但尚未完整接入 `pi-mono` agent loop / tool calling / streaming 模型。
- 不要把 pi-agent 退回散落在 Java 中的 prompt/provider 代码。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-integration-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-integration.md`
- `docs/archive/2026-04/summaries/2026-04-29-pi-agent-integration-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-code-reference-integration-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-code-reference-integration.md`
- `docs/archive/2026-04/summaries/2026-04-29-pi-agent-code-reference-integration-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-session-transcript-bootstrap-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-session-transcript-bootstrap.md`
- `docs/archive/2026-04/summaries/2026-04-29-pi-agent-session-transcript-bootstrap-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-coding-agent-bootstrap-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-coding-agent-bootstrap.md`
- `docs/archive/2026-04/summaries/2026-04-29-pi-agent-coding-agent-bootstrap-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-pi-agent-agent-session-runtime-refactor-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-pi-agent-agent-session-runtime-refactor.md`
- `docs/archive/2026-04/summaries/2026-04-29-pi-agent-agent-session-runtime-refactor-summary.md`

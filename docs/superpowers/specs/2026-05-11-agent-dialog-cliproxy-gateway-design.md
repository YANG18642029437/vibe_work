# Agent Dialog 接入 CLIProxy 网关设计

日期：2026-05-11  
状态：已实施（2026-05-11）  
关联文档：
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`
- `docs/modules/agent-dialog/ARCHITECTURE.md`

---

## 1. 背景

当前 `agent-dialog` 已具备 `codex` / `claude` / `fake` 三类 provider 运行链路，但模型上游配置仍偏分散。

现状问题：

1. 上游模型入口不统一，`codex` 与 `claude` 的接入路径和配置方式不一致。
2. Web 侧可以切换模型，但缺少“网关模型目录”的统一来源。
3. 需要接入一条统一网关（CLIProxy），由网关托管 `codex`、`deepseek`、`kimi` 等上游认证与转发。

目标是让 `agent-dialog` 以“单网关入口”的方式访问大模型，保留现有会话、SSE、审批、工具块能力。

---

## 2. 目标

1. `agent-dialog` 新增统一 `LLM Gateway` 配置层，支持 CLIProxy 作为唯一上游入口。
2. `codex` provider 默认走 CLIProxy（OpenAI-compatible base URL + API key）。
3. 支持在运行期下发可选模型列表（含 `codex`、`deepseek`、`kimi`，必要时可含 `claude`）。
4. 保持现有会话协议与 UI 行为不破坏：`POST /v1/sessions`、`PUT /v1/sessions/:id/model`、SSE 事件流不变。
5. 失败可快速回滚到“直连默认上游”模式。

---

## 3. 非目标

1. 本轮不做多网关租户治理（每租户不同网关）。
2. 本轮不引入复杂 Runtime Capability Model。
3. 本轮不改动 control-plane 的职责边界（control-plane 不代理 LLM 请求）。
4. 本轮不在仓库硬编码任何 API key。

---

## 4. 总体方案

## 4.1 架构分层

```text
Web (模型/模式切换)
  -> agent-dialog runtime API
    -> Provider Adapter (codex / claude / fake)
      -> LLM Gateway 配置层（CLIProxy）
        -> OpenAI compatible (/v1/*)
        -> Claude compatible (/v1/messages)
        -> CLIProxy 上游聚合（codex / deepseek / kimi / claude）
```

关键点：

1. Web 只与 `agent-dialog` 交互，不直连 CLIProxy。
2. control-plane 继续只负责 project/session/sandbox 生命周期，不参与模型请求转发。
3. `agent-dialog` 在 provider 内统一注入网关配置。

## 4.2 运行模式

1. `gateway-on`：provider 走 CLIProxy。
2. `gateway-off`：provider 走原有直连配置（回滚模式）。

通过环境变量开关控制，不改接口协议。

---

## 5. 配置设计（`.env.<service>`）

用户侧只维护统一 gateway 配置。fake 本地单独启动 `agent-dialog` 时写入 `.env.agent-dialog`；OpenSandbox/准生产由 `.env.control-plane` 传给 control-plane，再由 control-plane 注入 sandbox。

```env
# 是否开启网关总开关
VIBE_WORK_LLM_GATEWAY_ENABLED=true

# CLIProxy 地址（示例）
VIBE_WORK_LLM_GATEWAY_BASE_URL=http://61.184.12.127:31317

# CLIProxy 访问密钥（禁止提交到仓库）
VIBE_WORK_LLM_GATEWAY_API_KEY=***REDACTED***

# 网关请求超时
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000

# 网关模型目录（JSON，供 UI/运行态使用）
VIBE_WORK_LLM_GATEWAY_MODELS_JSON=[
  {"id":"gpt-5.5","label":"GPT-5.5","provider":"codex","runnerMode":"codex_app_server"},
  {"id":"gpt-5.4","label":"GPT-5.4","provider":"codex","runnerMode":"codex_app_server"},
  {"id":"deepseek-chat","label":"DeepSeek Chat","provider":"codex","runnerMode":"codex_app_server"},
  {"id":"kimi-k2","label":"Kimi K2","provider":"codex","runnerMode":"codex_app_server"}
]
```

兼容策略：

1. 当 `VIBE_WORK_LLM_GATEWAY_ENABLED=false` 时，`agent-dialog` 忽略网关键，沿用原配置。
2. 当 `MODELS_JSON` 缺失时，继续返回 provider 默认模型清单。
3. `OPENAI_*`、`ANTHROPIC_*` 和 `VIBE_WORK_ANTHROPIC_*` 由 agent-dialog 根据统一 gateway 配置派生，不作为用户侧必填配置维护。
4. API key 仅从环境变量读取，不写入日志，不下发到前端。

安全说明：

1. 任何已暴露在聊天记录的 key 都应视为已泄露，建议立刻轮换。
2. 仓库内仅允许 `.env.<service>.example` 放占位符。

---

## 6. provider 接入策略

## 6.1 Codex provider（主链路）

`CodexAppServerProvider` 注入策略：

1. 若网关开启，则将 `openai_base_url` 指向 `VIBE_WORK_LLM_GATEWAY_BASE_URL`。
2. 若网关开启，则将 `OPENAI_API_KEY` 注入为 `VIBE_WORK_LLM_GATEWAY_API_KEY`。
3. `setModel` 继续使用原接口，模型值直接传入（如 `gpt-5.5`、`deepseek-chat`、`kimi-k2`）。

这样可保持：

1. 现有工具块、SSE、审批事件流实现不变。
2. 上游切换由 CLIProxy 负责，`agent-dialog` 无需了解各厂商鉴权细节。

## 6.2 Claude provider（通过 CLIProxy 的 Claude 协议）

`ClaudeProvider` 可通过 CLIProxy 的 `/v1/messages` 接口工作，关键点如下：

1. `ANTHROPIC_BASE_URL` 指向 `VIBE_WORK_ANTHROPIC_BASE_URL`（示例：`http://61.184.12.127:31317`）。
2. `ANTHROPIC_AUTH_TOKEN` 使用 `VIBE_WORK_ANTHROPIC_AUTH_TOKEN`。
3. 默认模型可配置为 `VIBE_WORK_ANTHROPIC_DEFAULT_MODEL`，不强制要求 `claude-*` 前缀。
4. 模型名可直接使用网关可识别模型，如 `gpt-5.5`、`deepseek-*`、`kimi-*`，只要 CLIProxy 已完成模型路由映射。

说明：

1. “Claude provider”指请求/响应协议是 Claude（Anthropic）格式，不等价于“必须调用 claude 官方模型”。
2. 若某模型返回 `unknown provider for model ...`，说明该模型尚未在 CLIProxy 后端完成 provider 路由。

---

## 7. API 与数据契约调整

在不破坏现有协议前提下，补充会话快照字段：

1. `availableModels`: 当前 session 可选模型列表（来源：网关模型目录或 provider 默认值）。
2. `gateway`: 仅返回非敏感信息：
   - `enabled`
   - `baseUrl`（可做脱敏）
   - `source`（`cliproxy`）

涉及接口：

1. `POST /v1/sessions`
2. `GET /v1/sessions/:sessionId`
3. SSE `status` 事件（可选补充当前模型与上下文占用）

不变接口：

1. `PUT /v1/sessions/:sessionId/model`
2. `PUT /v1/sessions/:sessionId/mode`
3. `POST /v1/sessions/:sessionId/messages`

---

## 8. 实施步骤

## 8.1 Phase A：配置层

1. 在 `apps/agent-dialog/src/config.ts` 增加 `llmGateway` 配置段。
2. 统一读取与校验 `baseUrl/apiKey/models/timeout`。
3. 输出安全日志（不打印明文 key）。

验收：

1. 启动日志可看到 `gateway enabled/baseUrl`。
2. 未配置 key 时给出明确错误提示。

## 8.2 Phase B：Codex 注入

1. 在 `CodexAppServerProvider` 启动参数中注入 gateway base URL。
2. provider 运行环境注入 gateway API key。
3. 保持 `ensureCodexAuth` 与现有 `CODEX_HOME` 行为兼容。

验收：

1. `provider=codex` 发送消息可正常返回。
2. 切模型 `gpt-5.5/deepseek-chat/kimi-k2` 后能成功调用（以网关实际支持为准）。

## 8.3 Phase C：会话模型目录

1. session snapshot 增加 `availableModels`。
2. Web 使用 runtime 下发模型，减少硬编码 fallback。

验收：

1. 不同环境切换 `.env` 后，模型列表随配置变化。
2. 前端切换模型后，下一次消息按新模型执行。

## 8.4 Phase D：回滚与灰度

1. 支持 `VIBE_WORK_LLM_GATEWAY_ENABLED=false` 一键回滚。
2. 保留原有 provider 默认模型逻辑作为兜底。

验收：

1. 关闭网关后仍可走原直连链路。

---

## 9. 风险与规避

1. 风险：网关不完全兼容 OpenAI Responses/Codex app-server 事件语义。  
   规避：先灰度 `gpt-5.x`，再逐步放开 `deepseek/kimi`。

2. 风险：模型名与网关路由规则不一致。  
   规避：使用 `MODELS_JSON` 显式维护模型 ID，不在代码里写死。

3. 风险：API key 泄露。  
   规避：仅 env 注入、日志脱敏、密钥轮换机制。

---

## 10. 验收清单（最小闭环）

1. `codex` 项目创建并进入工作台，session ready。
2. `PUT /model` 切到 `gpt-5.5`，消息返回正常。
3. `PUT /model` 切到 `deepseek-chat`，消息返回正常（若网关支持）。
4. `PUT /model` 切到 `kimi-k2`，消息返回正常（若网关支持）。
5. SSE 工具块、思考块、审批块展示不退化。
6. 关闭网关开关后，原链路可用。
7. `claude` 项目通过 `/v1/messages` 路径可正常收到 Claude 协议格式返回（含流式 SSE）。

---

## 11. 建议的下一步

1. 先按 Phase A/B 落地，优先打通 `codex + gpt-5.5`。
2. 再做 Phase C，把网关模型目录真正接到 Web 选择器。
3. 最后灰度 `deepseek/kimi`，逐模型做 smoke。

---

## 12. 实测记录（2026-05-11）

针对 `http://61.184.12.127:31317` 的在线探测结果：

1. `GET /v1/models` 可返回模型列表，包含 `gpt-5.x`、`deepseek-*`、`kimi-*`。
2. `POST /v1/chat/completions`、`POST /v1/responses` 可正常返回（OpenAI 协议）。
3. `POST /v1/messages`（`anthropic-version: 2023-06-01`）可正常返回 Claude 协议结构（非流式）。
4. `POST /v1/messages` + `stream=true` 返回 `text/event-stream`，事件包含 `message_start`、`content_block_start`、`content_block_delta`，可被 Claude 客户端解析。
5. 当前实例对 `claude-*` 模型名返回 `unknown provider for model ...`，说明该实例暂未配置 Claude 上游路由；不影响使用 `gpt/deepseek/kimi` 通过 Claude 协议调用。

---

## 13. 实施落地清单（2026-05-11）

已落地改动：

1. `apps/agent-dialog` 新增网关配置层（`VIBE_WORK_LLM_GATEWAY_*`、`VIBE_WORK_ANTHROPIC_*`）及启动期缺省校验。
2. `codex` provider 支持网关注入：自动注入 `CODEX_OPENAI_BASE_URL/OPENAI_API_KEY`。
3. `claude` provider 支持网关注入：自动注入 `ANTHROPIC_BASE_URL/ANTHROPIC_AUTH_TOKEN`，并支持 `VIBE_WORK_ANTHROPIC_DEFAULT_MODEL`。
4. session snapshot 与 connected 事件补齐 `availableModels`、`gateway` 摘要字段。
5. `apps/web` 优先使用 runtime 下发模型列表，并补齐网关错误提示（401、unknown provider、timeout）。
6. `.env.agent-dialog.example`、`.env.control-plane.example`、`README.md`、`docs/runbooks/smoke-tests.md` 已补齐 CLIProxy 接入说明与 smoke 步骤。

# agent-dialog 接入 CLIProxy 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 在 `vibe_work` 中把 `agent-dialog` 的大模型上游统一接入 CLIProxy，保证 `codex` 与 `claude` 两条 provider 链路都可通过网关使用 `gpt-5.x / deepseek / kimi`，并保持现有 SSE、审批、消息块渲染协议不退化。

**Architecture:** `web -> agent-dialog runtime API -> provider adapter -> CLIProxy`。`control-plane` 不代理消息，不参与模型路由。`agent-dialog` 负责网关配置注入、会话模型目录下发、运行时状态同步与错误可视化。

**Tech Stack:** `apps/agent-dialog`（Fastify + TypeScript）、`apps/web`（React + Vite + shadcn/ui）、CLIProxy OpenAI/Claude 兼容协议、SSE transcript/replay。

---

日期：2026-05-11  
状态：已完成（2026-05-11）  
关联设计：
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`

---

## 1. 当前代码事实（执行前确认）

1. `agent-dialog` 已有 `codex/claude/fake` provider 注册与运行链路。
2. `web` 已支持 runtime 模型切换接口（`PUT /v1/sessions/:sessionId/model`）。
3. `session` 协议已可承载 `defaults/model/permissionMode`，可继续扩展 `availableModels`。
4. 当前 Claude 通道可解析 tool/thinking/message，但模型目录仍以本地默认与 fallback 为主。

---

## 2. 执行顺序

1. 先做网关配置层（不改行为）。
2. 再打通 codex 网关注入。
3. 再打通 claude 网关注入（Anthropic 协议）。
4. 最后补 Web 模型目录与端到端回归。

---

### Task 1：新增 agent-dialog 网关配置层（配置与校验）

**Files:**
- Modify: `apps/agent-dialog/src/config.ts`
- Modify: `apps/agent-dialog/src/index.ts`
- Test: `apps/agent-dialog/tests/providers/*`（按实际新增）

- [x] **Step 1: 增加 LLM Gateway 配置对象**

新增并解析：

1. `VIBE_WORK_LLM_GATEWAY_ENABLED`
2. `VIBE_WORK_LLM_GATEWAY_BASE_URL`
3. `VIBE_WORK_LLM_GATEWAY_API_KEY`
4. `VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS`
5. `VIBE_WORK_LLM_GATEWAY_MODELS_JSON`
6. `VIBE_WORK_ANTHROPIC_BASE_URL`
7. `VIBE_WORK_ANTHROPIC_AUTH_TOKEN`
8. `VIBE_WORK_ANTHROPIC_DEFAULT_MODEL`

- [x] **Step 2: 配置安全策略**

1. 日志只打印 `enabled/baseUrl`，不打印 key 明文。
2. `enabled=true` 但关键配置缺失时，给出明确启动错误。
3. 为 `MODELS_JSON` 增加格式校验与兜底。

- [x] **Step 3: 添加配置单测**

覆盖：

1. 正常配置加载；
2. key 缺失报错；
3. JSON 非法回退；
4. 脱敏日志检查（如有日志封装）。

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

---

### Task 2：codex provider 接入 CLIProxy（OpenAI 协议）

**Files:**
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Modify: `apps/agent-dialog/src/providers/provider-registry.ts`（如需注入配置）
- Test: `apps/agent-dialog/tests/providers/*`

- [x] **Step 1: 注入 base URL 与 API key**

当 `VIBE_WORK_LLM_GATEWAY_ENABLED=true` 时：

1. `openai_base_url` 指向 CLIProxy；
2. 运行环境使用网关 API key；
3. 兼容保留原 `OPENAI_BASE_URL/OPENAI_API_KEY` 回滚路径。

- [x] **Step 2: 模型透传保持不变**

`PUT /v1/sessions/:id/model` 下发模型后，provider 直接透传：

1. `gpt-5.5`
2. `deepseek-*`
3. `kimi-*`

- [x] **Step 3: codex 链路回归**

1. `POST /messages` 返回正常；
2. SSE `assistant.delta / tool-call.* / status / turn.completed` 不退化；
3. 错误信息可读（401/502/unknown provider）。

Run:

```bash
pnpm --dir apps/agent-dialog test -- providers
pnpm --dir apps/agent-dialog test -- session-routes
```

---

### Task 3：claude provider 接入 CLIProxy（Claude 协议）

**Files:**
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`（如需同步默认模型）
- Test: `apps/agent-dialog/tests/providers/claude-provider.test.ts`

- [x] **Step 1: 注入 Anthropic 端点配置**

当网关开启时：

1. `ANTHROPIC_BASE_URL` 指向 CLIProxy；
2. `ANTHROPIC_AUTH_TOKEN` 使用网关 key；
3. 默认模型从 `VIBE_WORK_ANTHROPIC_DEFAULT_MODEL` 读取。

- [x] **Step 2: 明确模型命名策略**

1. Claude 通道不强制 `claude-*`。
2. 只要 CLIProxy 支持路由，可使用 `gpt/deepseek/kimi`。
3. 若模型未映射，透传 `unknown provider for model` 错误到 UI。

- [x] **Step 3: Claude 返回格式兼容验证**

验证：

1. 非流式 `/v1/messages` 结构可被 SDK 解析；
2. 流式 SSE `message_start/content_block_*` 可被 SDK 解析；
3. 工具审批流（`requestApproval`）仍可触发并展示。

Run:

```bash
pnpm --dir apps/agent-dialog test -- claude-provider
pnpm --dir apps/agent-dialog test -- session-routes
```

---

### Task 4：会话模型目录下发与 Web 接入

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: session snapshot 增加 `availableModels`**

来源优先级：

1. `VIBE_WORK_LLM_GATEWAY_MODELS_JSON`
2. provider 内置默认模型

- [x] **Step 2: Web 模型选择器改用 runtime 下发**

1. 优先使用 `availableModels`；
2. fallback 保留当前静态列表（仅兜底）；
3. 切模型后通过 `PUT /model` 立即生效。

- [x] **Step 3: 错误可视化**

补齐网关典型错误提示：

1. Invalid API key（401）
2. unknown provider for model（502）
3. upstream timeout（504/超时）

Run:

```bash
pnpm --dir apps/web test -- agent-dialog-panel
pnpm --dir apps/web typecheck
pnpm --dir apps/web build
```

---

### Task 5：环境模板、文档与 smoke 验收

**Files:**
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `docs/runbooks/smoke-tests.md`（如有新增步骤）
- Modify: `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`（更新实施状态）

- [x] **Step 1: `.env.example` 增加网关配置样例（占位符）**

要求：

1. 不写真实 key；
2. 写明 codex/claude 两条路径对应的变量。

- [x] **Step 2: 补 README 与 runbook**

新增：

1. CLIProxy 接入启动命令；
2. `codex` 与 `claude` 各自 smoke 操作步骤；
3. 常见报错排查表。

- [x] **Step 3: 端到端 smoke（必须留证据）**

最小闭环：

1. 创建 `codex` 项目，模型 `gpt-5.5` 发消息成功；
2. 切到 `deepseek/kimi` 成功（网关支持时）；
3. 创建 `claude` 项目，走 Claude 协议发消息成功；
4. 审批模式下出现审批卡并可执行“允许/拒绝/改模式”。

---

## 3. 上线与回滚策略

## 3.1 灰度顺序

1. 先灰度 `codex + gpt-5.5`；
2. 再放开 `deepseek/kimi`；
3. 最后灰度 `claude` provider 网关路径。

## 3.2 回滚开关

1. `VIBE_WORK_LLM_GATEWAY_ENABLED=false`：整体退回旧链路。
2. 保留 `OPENAI_BASE_URL/OPENAI_API_KEY` 与现有 `CLAUDE_*` 配置兼容一版。

---

## 4. 验收清单（Done 定义）

- [x] `agent-dialog` 网关配置完整，启动校验可用。
- [x] `codex` 通过 CLIProxy 正常对话、工具调用、SSE 渲染正常。
- [x] `claude` 通过 CLIProxy（Claude 协议）正常对话，非流式与流式都可解析。
- [x] `web` 使用 runtime `availableModels`，模型切换生效且错误可见。
- [x] `.env.example` / `README` / runbook 更新完成。
- [x] 全量测试与 smoke 记录通过并归档。

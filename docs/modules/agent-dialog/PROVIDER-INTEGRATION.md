# Agent Dialog Provider 接入指南

本文记录 `agent-dialog` 接入 Codex、Claude 以及后续其它 provider 时必须实现和同步维护的功能。它是当前实现事实的导航文档，不替代源码和测试；当 Codex 或 Claude 新增能力、事件、配置或 SDK/API 行为变化时，必须同步更新本文。

## 当前入口

| 关注点 | 当前文件 |
|---|---|
| Provider 统一接口 | `apps/agent-dialog/src/providers/provider-adapter.ts` |
| Provider 注册和默认模型 | `apps/agent-dialog/src/providers/provider-registry.ts` |
| Provider catalog | `apps/agent-dialog/src/providers/provider-catalog.ts` |
| Codex provider | `apps/agent-dialog/src/providers/codex-app-server-provider.ts` |
| Claude provider | `apps/agent-dialog/src/providers/claude-provider.ts` |
| Fake provider | `apps/agent-dialog/src/providers/fake-provider.ts` |
| Session / queue / run 编排 | `apps/agent-dialog/src/sessions/dialog-process.ts` |
| Runtime 状态和 provider state dir | `apps/agent-dialog/src/sessions/runtime-state-store.ts` |
| Workspace system prompt | `apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts` |
| 附件 prompt context | `apps/agent-dialog/src/uploads/uploaded-file.ts` |
| AgentEvent 规格 | `docs/openspec/specs/agent-event/spec.md` |
| Provider capability 协议 | `docs/protocols/provider-capability.md` |

核心测试入口：

```bash
pnpm --dir apps/agent-dialog test -- \
  tests/providers/codex-app-server-provider-contract.test.ts \
  tests/providers/claude-provider-contract.test.ts \
  tests/sessions/dialog-process.test.ts \
  tests/provider-routes.test.ts
```

## ProviderAdapter 契约

所有 provider 必须实现 `ProviderAdapter`：

```ts
interface ProviderAdapter {
  name: ProviderName;
  runnerMode: RunnerMode;
  run(input: ProviderUserMessage): AsyncGenerator<Omit<AgentEventEnvelope, "seq">>;
}
```

`DialogProcess` 负责：

1. 解析上传附件并传给 provider。
2. 应用 runtime defaults 和单次 message overrides。
3. 串行执行 provider run。
4. 生成和注入 workspace system prompt。
5. 捕获 `externalSessionId` 并持久化，用于下一轮 resume。
6. 统一写 transcript、replay buffer、SSE live stream、session metadata、workspace changed files。
7. 管理 queue、interrupt、approval 和 active run timeout。

Provider 负责：

1. 把 `ProviderUserMessage` 转换成目标 SDK / CLI / app-server 输入。
2. 把 provider 私有事件转换成统一 `AgentEvent`。
3. 保持用户可见 `message.user` 为原始用户输入，不把内部 system prompt 或附件摘要回显成用户文本。
4. 遵守 `abortSignal`，支持主动 interrupt 或尽力停止。
5. 需要审批时调用 `requestApproval`，不要绕过 `DialogProcess` 直接写 Web 状态。
6. 不直接分配 `seq`，不直接写 transcript，不直接广播 SSE。

## 必备能力清单

新增 provider 或升级 Codex / Claude 时，至少检查以下能力。

| 能力 | 必须实现的逻辑 | 相关测试 |
|---|---|---|
| Catalog | 在 `provider-catalog.ts` 暴露 provider id、displayName、runnerMode、models、capabilities、enabled 状态 | `tests/provider-routes.test.ts` |
| Registry | 在 `provider-registry.ts` 注册 provider、runner mode、默认模型和 gateway 模型过滤规则 | provider catalog 测试 |
| Message run | `run()` 收到 `ProviderUserMessage` 后发出 `turn.started`、`message.user`、assistant 事件和 `turn.completed` | provider contract test |
| Workspace system prompt | 将 `workspaceSystemPrompt` 注入给模型输入，但不污染 `message.user` | provider contract test |
| Attachments | 使用 `appendAttachmentContext()` 把已解析附件路径追加到模型 prompt | provider contract test |
| Model | 使用 `input.model` 或 gateway 默认模型，不硬编码单一模型 | provider contract test / config test |
| Permission mode | 将 `default`、`acceptEdits`、`plan`、`bypassPermissions` 映射到 provider 支持的权限模式 | provider contract test |
| Thinking | 如果 provider 支持 thinking，消费 `thinkingEnabled` 并输出 `reasoning.delta` | provider contract test |
| Tool call | 将 provider tool start / output 映射为 `tool.started`、`tool.output` | provider contract test |
| Approval | 将 provider 的工具使用、命令执行或文件修改审批映射到 `requestApproval` | provider contract test / session route test |
| Interrupt | 监听 `abortSignal`，停止当前 provider run，并输出 interrupted completion | `dialog-process.test.ts` |
| Resume | 从 provider 事件中捕获 `externalSessionId`，下一轮传回 provider | `dialog-process.test.ts` |
| Status | 输出运行阶段、模型、context usage 等 `status` 事件，供 Web 展示 | provider contract test |
| File changes | 将 provider 或 observer 发现的文件变化转换为 `file_changed` | `dialog-process.test.ts` |
| Env / auth | 通过 provider state dir 和 gateway env 派生鉴权配置，不泄露 token 到事件或 catalog | config / provider tests |
| State root | 使用 `stateRoot` 下的 provider 独立目录保存 provider 私有状态 | runtime state tests |

## Codex 当前实现

Codex provider 位于 `apps/agent-dialog/src/providers/codex-app-server-provider.ts`，当前 runner mode 为 `codex_app_server`。

### 输入链路

1. `DialogProcess` 调用 `CodexAppServerProvider.run(input)`。
2. provider 先输出 `turn.started` 和用户可见的 `message.user`。
3. provider 构造实际模型 prompt：
   - `prependWorkspaceSystemPrompt(input.text, input.workspaceSystemPrompt)`
   - `appendAttachmentContext(..., input.attachments)`
4. `SpawnCodexAppServerRunner` 连接 Codex app-server。
5. runner 执行 `initialize`、`initialized`。
6. runner 使用 `thread/resume` 或 `thread/start` 创建/恢复线程。
7. runner 调用 `turn/start`，把 prompt 放入 text input。
8. runner 读取 app-server notifications 并回传给 provider。

### 状态和鉴权

Codex 运行时会使用 `providerStateDirs(stateRoot).codex` 作为 `CODEX_HOME`。启用 CLIProxy / LLM gateway 时，通过 `buildCodexGatewayEnv()` 派生 OpenAI-compatible 环境变量。

### 事件归一化

Codex 私有事件必须归一化为：

- `turn.started`
- `message.user`
- `assistant.delta`
- `assistant.message`
- `reasoning.delta`
- `tool.started`
- `tool.output`
- `approval.requested`
- `status`
- `file_changed`
- `turn.completed`

当 Codex app-server 新增事件、字段或审批类型时，需要同步：

1. `extract*` 解析函数。
2. `AgentEvent` 类型和 `docs/openspec/specs/agent-event/spec.md`。
3. Web event reducer / render item，如果该事件需要展示。
4. `tests/providers/codex-app-server-provider-contract.test.ts`。
5. 本文的 Codex 小节。

## Claude 当前实现

Claude provider 位于 `apps/agent-dialog/src/providers/claude-provider.ts`，当前 runner mode 为 `claude_sdk`。

### 输入链路

1. `DialogProcess` 调用 `ClaudeProvider.run(input)`。
2. provider 先输出 `turn.started` 和用户可见的 `message.user`。
3. provider 构造实际模型 prompt：
   - `prependWorkspaceSystemPrompt(input.text, input.workspaceSystemPrompt)`
   - `appendAttachmentContext(..., input.attachments)`
4. `createQuery()` 解析 permission mode、model、gateway env。
5. 如果测试或注入了 `queryFactory`，走 queryFactory；否则调用 Claude Agent SDK `query()`。
6. provider 消费 SDK message stream，并归一化为 `AgentEvent`。

### 状态和鉴权

Claude 运行时会使用 `providerStateDirs(stateRoot).claude` 作为 `CLAUDE_CONFIG_DIR`。启用 CLIProxy / LLM gateway 时，通过 `buildClaudeGatewayEnv()` 派生 Anthropic-compatible 环境变量。Claude gateway 模型不强制必须是 `claude-*` 名称，模型可由上游网关映射。

### 事件归一化

Claude SDK message 必须归一化为：

- `turn.started`
- `message.user`
- `assistant.delta`
- `assistant.message`
- `reasoning.delta`
- `tool.started`
- `tool.output`
- `approval.requested`
- `status`
- `file_changed`
- `turn.completed`

当 Claude Agent SDK 新增消息类型、tool 事件、权限模式或 system prompt 注入方式时，需要同步：

1. `extractClaude*` 解析函数。
2. `createQuery()` 的 SDK options。
3. permission mode / approval 映射。
4. `AgentEvent` 类型和 `docs/openspec/specs/agent-event/spec.md`。
5. Web event reducer / render item，如果该事件需要展示。
6. `tests/providers/claude-provider-contract.test.ts`。
7. 本文的 Claude 小节。

## 新增 Provider 接入步骤

新增 provider 时按以下顺序做，避免漏掉 Web 和协议层。

1. 定义 provider id 和 runner mode。
   - 更新 `ProviderName`、`RunnerMode`。
   - 明确 display name、默认模型、是否支持 thinking、approval、interrupt、attachments。

2. 实现 provider adapter。
   - 新增 `apps/agent-dialog/src/providers/<provider>-provider.ts`。
   - 实现 `ProviderAdapter.run()`。
   - 保持 `message.user` 原文。
   - 使用 `prependWorkspaceSystemPrompt()` 和 `appendAttachmentContext()` 构造实际模型输入。
   - 遵守 `abortSignal`。
   - 将 provider 私有事件转换为统一 `AgentEvent`。

3. 接入 provider registry。
   - 更新 `provider-registry.ts`。
   - 更新 `provider-catalog.ts` 的 capability 和 models。
   - 如果走 CLIProxy / LLM gateway，补充 env 派生逻辑和模型过滤规则。

4. 接入 session 创建。
   - 更新 `session-routes.ts` 的 zod enum。
   - 更新 control-plane / Web 中 provider 和 runner mode 的类型、表单、默认值。

5. 接入 state root。
   - 在 `providerStateDirs()` 中增加 provider 私有目录，或确认该 provider 不需要私有状态。
   - 不把 provider 私有状态写入 workspace 业务文件。

6. 接入 runtime defaults。
   - 处理 model。
   - 处理 permission mode。
   - 处理 thinkingEnabled。
   - 处理 provider 不支持能力时的降级和 statusMessage。

7. 接入事件和 Web 展示。
   - 如果复用现有 `AgentEvent`，只加 provider contract tests。
   - 如果新增事件类型，先改 `agent-event.ts` 和 `docs/openspec/specs/agent-event/spec.md`，再改 Web reducer 和 UI。

8. 补测试。
   - 新增 provider contract test。
   - provider catalog test。
   - session route enum / create session test。
   - attachment prompt test。
   - workspace system prompt injection test。
   - resume / externalSessionId test。
   - approval / interrupt test，如果该 provider 支持。

9. 更新文档。
   - 本文新增 provider 小节。
   - `docs/protocols/provider-capability.md`。
   - `docs/openspec/specs/agent-event/spec.md`，如果事件变化。
   - `docs/modules/agent-dialog/FLOWS.md`，如果流程变化。
   - README 或 runbook 中的 provider smoke 命令，如果运行方式变化。

## Codex / Claude 功能升级同步清单

每次升级 Codex app-server、Codex CLI、Claude Agent SDK 或 CLIProxy gateway 时，按下面清单检查。

| 变化类型 | 必须同步 |
|---|---|
| 新模型或模型目录变化 | gateway models 配置、provider catalog、README gateway 示例 |
| 新权限模式 | `PermissionMode`、provider 映射、Web 控件、permission mode smoke |
| 新 tool / approval 类型 | provider 解析、`approval.requested` payload、Web approval UI、测试 |
| 新 reasoning / thinking 字段 | provider 解析、`reasoning.delta` payload、Web render item、测试 |
| 新文件修改事件 | `file_changed` 映射、workspace observability store、协议和测试 |
| 新 context usage 字段 | `context-usage.ts`、`status` payload、Web 状态展示 |
| system prompt 注入方式变化 | `workspace-system-prompt.ts`、provider prompt / SDK options、设置页展示 |
| resume 语义变化 | external session id 捕获、stale session fallback、恢复测试 |
| 鉴权路径变化 | provider state dir、env 派生、runbook，不记录真实密钥 |
| app-server / SDK 原始事件变化 | `extract*` 函数、provider contract tests、`docs/openspec/specs/agent-event/spec.md` |

维护原则：

- 先改 contract test，再改 provider。
- Provider 私有字段不要直接穿透到 Web。
- 所有可见事件必须归一化为 `AgentEvent`。
- 所有密钥只通过环境变量、state dir 或 control-plane 注入，不进入 catalog、transcript、runtime config safe 文件或文档。
- 如果 Codex 和 Claude 都支持同类新能力，优先在 `ProviderUserMessage` 或共享 helper 中抽象，避免两个 provider 各自发明语义。

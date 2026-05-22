## ADDED Requirements

### Requirement: Web reads provider catalog from agent-dialog
系统 MUST 让 Web 通过 sandbox `agent-dialog` 直接读取 provider catalog。

#### Scenario: Web displays provider options
- **WHEN** Web knows `agentDialogBaseUrl`
- **THEN** Web MUST call `GET /v1/providers`
- **AND** `agent-dialog` MUST respond directly
- **AND** `control-plane` MUST NOT proxy the provider catalog

### Requirement: Provider catalog exposes stable provider state
系统 MUST 为每个 provider 返回安装状态、认证状态、启用状态、默认模型、模型目录、能力开关和不可用原因。

#### Scenario: Provider is available
- **WHEN** provider is installed and authentication requirements are satisfied
- **THEN** `installed`、`authenticated` and `enabled` MUST be `true`
- **AND** `statusMessage` MUST be `null`

#### Scenario: Provider is unavailable
- **WHEN** provider authentication or gateway configuration is invalid
- **THEN** `enabled` MUST be `false`
- **AND** `statusMessage` MUST contain a short non-sensitive troubleshooting reason

### Requirement: Gateway models are filtered by provider and runner mode
系统 MUST 在启用 LLM gateway 时，按 provider 和 runner mode 过滤结构化模型目录。

#### Scenario: Gateway config contains multiple provider models
- **WHEN** gateway model config contains models for multiple providers
- **THEN** `codex` catalog MUST include only models matching `provider=codex` and `runnerMode=codex_app_server`
- **AND** `claude` catalog MUST include only models matching `provider=claude` and `runnerMode=claude_sdk`

### Requirement: Provider catalog does not leak secrets
系统 MUST 确保 provider catalog 响应不包含 API key、token、认证文件路径中的敏感内容或 gateway secret。

#### Scenario: Gateway uses secrets
- **WHEN** gateway config contains `apiKey` or `anthropicAuthToken`
- **THEN** `GET /v1/providers` response MUST NOT contain the secret value
- **AND** `authenticated` MUST expose only boolean state

### Requirement: Web controls use provider capabilities
系统 MUST 让 Web 根据 provider catalog 的 `capabilities` 控制运行期功能入口。

#### Scenario: Chat panel renders tools
- **WHEN** Web has loaded capabilities for the current session provider
- **THEN** approval、attachments、dynamic model、interrupt、thinking and slash command controls MUST prefer provider capability values
- **AND** Web MAY fall back to session view compatibility fields while the catalog is not loaded

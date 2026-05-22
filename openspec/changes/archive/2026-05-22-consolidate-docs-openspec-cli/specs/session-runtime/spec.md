## ADDED Requirements

### Requirement: Runtime bootstrap is owned by control-plane
系统 MUST 让 Web 先通过 `control-plane` 创建或恢复项目 runtime，再创建或恢复 `agent-dialog` session。

#### Scenario: Web enters project workspace
- **WHEN** Web 打开 `ProjectWorkspacePage`
- **THEN** Web MUST call `POST /projects/{projectId}/runtime`
- **AND** `control-plane` MUST ensure sandbox runtime exists
- **AND** Web MUST use returned runtime endpoint to create or restore the `agent-dialog` session

### Requirement: Runtime traffic bypasses control-plane
系统 MUST 让 Web 与 sandbox `agent-dialog` 直接传输 agent 运行期消息和流式事件。

#### Scenario: Web sends user message
- **WHEN** Web 已有 active `agent-dialog` session id
- **THEN** Web MUST call `POST /v1/sessions/:sessionId/messages`
- **AND** Web MUST subscribe to `GET /v1/sessions/:sessionId/events/stream`
- **AND** `control-plane` MUST NOT proxy messages or SSE streams

### Requirement: Permission mode is session runtime state
系统 MUST 将 permission mode 视为 `agent-dialog` session 设置。

#### Scenario: Web changes permission mode
- **WHEN** Web calls `PUT /v1/sessions/:sessionId/mode`
- **THEN** `agent-dialog` MUST update session permission mode
- **AND** `agent-dialog` MUST broadcast updated mode state to Web

### Requirement: Model selection affects future turns only
系统 MUST 将模型选择作为后续 provider turn 的默认值，不得修改已经排队或正在运行的 turn。

#### Scenario: Web changes model
- **WHEN** Web calls `PUT /v1/sessions/:sessionId/model`
- **THEN** `agent-dialog` MUST accept only model ids from the current session model catalog
- **AND** the selected model MUST take effect from the next user message

### Requirement: Transcript loads by page
系统 MUST 以 chunk/page 方式持久化和读取 transcript event，Web 首次加载不得拉取完整历史。

#### Scenario: Web opens workspace
- **WHEN** Web enters the workspace
- **THEN** Web MUST request the latest transcript page with bounded `limit`
- **AND** Web MUST NOT loop-load the full transcript on initial render

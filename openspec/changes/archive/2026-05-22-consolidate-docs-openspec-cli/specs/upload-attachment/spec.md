## ADDED Requirements

### Requirement: Attachment upload connects directly to agent-dialog
系统 MUST 让 Web 直接向 sandbox `agent-dialog` 上传 session 级附件。

#### Scenario: Web uploads attachments
- **WHEN** Web has `agentDialogBaseUrl` and `agentDialogSessionId`
- **THEN** Web MUST call `POST /v1/sessions/:sessionId/uploads`
- **AND** the request MUST use `multipart/form-data`
- **AND** `control-plane` MUST NOT proxy upload requests

### Requirement: Uploaded files are stored under session stateRoot
系统 MUST 将上传文件写入当前 session 的 `stateRoot/uploads/<uploadId>/<safeFileName>`。

#### Scenario: User uploads a valid file
- **WHEN** the uploaded file passes validation
- **THEN** `agent-dialog` MUST create an `upload_<id>` directory
- **AND** response storage MUST use `kind=agent_state`
- **AND** response `storage.relativePath` MUST be under `uploads/`

### Requirement: Web sends only UploadedFile references
系统 MUST 禁止 Web 自己拼接附件路径或构造绝对路径。

#### Scenario: Web sends a message with attachments
- **WHEN** Web calls `POST /v1/sessions/:sessionId/messages`
- **THEN** `input.attachments` MUST contain only `UploadedFile[]` returned by the upload API
- **AND** Web MUST NOT send local absolute paths, sandbox absolute paths, or arbitrary relative paths

### Requirement: Attachment integrity is verified before queueing
系统 MUST 在消息进入 provider queue 前校验附件对象、路径、文件存在性、大小和 sha256。

#### Scenario: Attachment references an invalid path
- **WHEN** `storage.relativePath` is outside `uploads/`, contains `..`, or resolves outside `<stateRoot>/uploads`
- **THEN** the message request MUST return 400
- **AND** the message MUST NOT enter provider queue

#### Scenario: Attachment file is missing or tampered
- **WHEN** the referenced file does not exist, is not a regular file, has different size, or has different sha256
- **THEN** the message request MUST return 400
- **AND** the message MUST NOT enter provider queue

### Requirement: Providers receive attachment path context
系统 MUST 在 provider prompt 后追加附件摘要，让 provider 通过 sandbox 内路径读取文件。

#### Scenario: Provider receives message with attachments
- **WHEN** a queued message contains resolved attachments
- **THEN** `agent-dialog` MUST append a `User attached files` section
- **AND** each attachment line MUST include fileName、mimeType、sizeBytes and sandbox absolutePath

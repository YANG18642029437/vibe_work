# 附件上传规格

## Purpose

描述 session 级附件上传、`UploadedFile`、消息附件引用、provider 路径摘要和上传安全边界。

## 当前事实来源

- Upload route：`apps/agent-dialog/src/routes/upload-routes.ts`
- 上传落盘：`apps/agent-dialog/src/uploads/upload-service.ts`
- UploadedFile schema：`apps/agent-dialog/src/uploads/uploaded-file.ts`
- 消息入队校验：`apps/agent-dialog/src/sessions/dialog-process.ts`
- Provider 输入契约：`apps/agent-dialog/src/providers/provider-adapter.ts`
- Web API client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Web chat 面板：`apps/web/src/components/chat/agent-dialog-panel.tsx`

## Requirements

### Requirement: 附件上传直连 agent-dialog
系统 MUST 让 Web 直接向 sandbox `agent-dialog` 上传 session 级附件。

#### Scenario: Web 上传附件
- **WHEN** Web 已有 `agentDialogBaseUrl` 和 `agentDialogSessionId`
- **THEN** Web MUST 调用 `POST /v1/sessions/:sessionId/uploads`
- **AND** 请求 MUST 使用 `multipart/form-data`
- **AND** `control-plane` MUST NOT 代理上传请求

### Requirement: 上传文件写入 session stateRoot
系统 MUST 将上传文件写入当前 session 的 `stateRoot/uploads/<uploadId>/<safeFileName>`。

#### Scenario: 用户上传有效文件
- **WHEN** 上传文件通过校验
- **THEN** `agent-dialog` MUST 创建 `upload_<id>` 目录
- **AND** 响应 storage MUST 使用 `kind=agent_state`
- **AND** 响应 `storage.relativePath` MUST 位于 `uploads/` 下

### Requirement: Web 只能发送 UploadedFile 引用
系统 MUST 禁止 Web 自己拼接附件路径或构造绝对路径。

#### Scenario: Web 发送带附件消息
- **WHEN** Web 调用 `POST /v1/sessions/:sessionId/messages`
- **THEN** `input.attachments` MUST 只包含 upload API 返回的 `UploadedFile[]`
- **AND** Web MUST NOT 发送本机绝对路径、sandbox 绝对路径或任意 relative path

### Requirement: 附件完整性在入队前校验
系统 MUST 在消息进入 provider queue 前校验附件对象、路径、文件存在性、大小和 sha256。

#### Scenario: 附件引用非法路径
- **WHEN** `storage.relativePath` 不在 `uploads/` 下、包含 `..` 或解析到 `<stateRoot>/uploads` 外部
- **THEN** 消息请求 MUST 返回 400
- **AND** 消息 MUST NOT 进入 provider queue

#### Scenario: 附件文件缺失或被篡改
- **WHEN** 引用文件不存在、不是普通文件、大小不匹配或 sha256 不匹配
- **THEN** 消息请求 MUST 返回 400
- **AND** 消息 MUST NOT 进入 provider queue

### Requirement: provider 接收附件路径摘要
系统 MUST 在 provider prompt 后追加附件摘要，让 provider 通过 sandbox 内路径读取文件。

#### Scenario: provider 接收带附件消息
- **WHEN** 队列消息包含已解析附件
- **THEN** `agent-dialog` MUST 追加 `User attached files` 段落
- **AND** 每个附件行 MUST 包含 fileName、mimeType、sizeBytes 和 sandbox absolutePath

## 接口

### `POST /v1/sessions/:sessionId/uploads`

- 请求格式：`multipart/form-data`
- 文件字段名：`file`
- 字段可重复出现
- 单文件最大：`10 MiB`
- 单次最多：`5` 个文件

响应：

```json
{
  "sessionId": "adlg_123",
  "uploads": [
    {
      "uploadId": "upload_abc",
      "fileName": "requirements.md",
      "mimeType": "text/markdown",
      "sizeBytes": 2048,
      "sha256": "abc",
      "storage": {
        "kind": "agent_state",
        "relativePath": "uploads/upload_abc/requirements.md"
      },
      "createdAt": "2026-05-11T12:00:00.000Z"
    }
  ]
}
```

## `UploadedFile`

```ts
interface UploadedFile {
  uploadId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  sha256: string
  storage: {
    kind: "agent_state"
    relativePath: string
  }
  createdAt: string
}
```

## 消息附件

`POST /v1/sessions/:sessionId/messages` 的 `input.attachments` 接收 `UploadedFile[]`。`agent-dialog` 会在入队前验证：

1. `UploadedFile` 符合 schema。
2. `storage.kind` 是 `agent_state`。
3. `relativePath` 位于 `uploads/` 下。
4. 归一化后的路径不包含 `..`。
5. 解析后的绝对路径仍位于 `<stateRoot>/uploads`。
6. 文件存在且是普通文件。
7. 文件大小和 sha256 与 `UploadedFile` 一致。

## provider 输入

provider prompt 后追加：

```text
User attached files:
- requirements.md (text/markdown, 2048 bytes): /workspace/project/.agent-state/uploads/upload_abc/requirements.md
```

## 安全边界

- 上传文件只写入 `<stateRoot>/uploads/<uploadId>/<safeFileName>`。
- 客户端文件名只保留安全 basename，并移除控制字符。
- 空文件拒绝上传。
- 单文件超过 `10 MiB` 拒绝上传。
- 单次超过 `5` 个文件拒绝上传。
- 当前拒绝 `.app`、`.bat`、`.cmd`、`.com`、`.exe`、`.msi`、`.scr`、`.sh` 后缀。
- 消息引用不能提供绝对路径，也不能通过 `..` 逃逸 uploads 目录。

## 修改规则

1. 修改 `UploadedFile` 字段时，必须同步 agent-dialog schema、Web `UploadedFile` 类型、上传 route 测试和本 spec。
2. 修改上传大小、数量或拒绝后缀时，必须同步 `upload-service.ts` / `uploaded-file.ts`、Web 提示和测试。
3. 修改附件入队校验时，必须同步 `dialog-process.ts` 和 `uploads/uploaded-file.test.ts`。
4. 修改 provider 附件摘要格式时，必须同步 Codex、Claude、fake provider contract tests。
5. 附件上传仍必须直连 `agent-dialog`，不得通过 `control-plane` 代理。

## 相关测试

- `apps/agent-dialog/tests/upload-routes.test.ts`
- `apps/agent-dialog/tests/uploads/uploaded-file.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`

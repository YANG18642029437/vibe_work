# Upload Attachment 协议

日期：2026-05-11  
状态：当前事实

## 作用

Upload Attachment 协议定义 Web、agent-dialog 和 provider 之间的 session 级附件上传契约。control-plane 不代理上传，上传文件由 sandbox 内 `agent-dialog` 写入当前 session 的 `stateRoot`。

## API

`POST /v1/sessions/:sessionId/uploads`

请求为 `multipart/form-data`，字段名为 `file`，可重复出现。第一版限制单文件最大 10 MiB，单次最多 5 个文件。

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

## UploadedFile

`UploadedFile` 是消息引用附件时唯一允许传递的对象。Web 不拼接路径，只回传 upload API 返回的对象。

```ts
interface UploadedFile {
  uploadId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storage: {
    kind: "agent_state";
    relativePath: string;
  };
  createdAt: string;
}
```

## Message Attachments

`POST /v1/sessions/:sessionId/messages` 的 `input.attachments` 接收 `UploadedFile[]`。`agent-dialog` 会在入队前验证：

1. `storage.kind` 是 `agent_state`。
2. `relativePath` 位于 `uploads/` 下。
3. 归一化后的路径仍位于 `<stateRoot>/uploads`。
4. 文件存在，大小和 sha256 与 `UploadedFile` 一致。

校验失败时消息返回 400，不进入 provider queue。

## Provider 输入

第一版 provider 通过路径引用读取附件。`agent-dialog` 会在用户 prompt 后追加：

```text
User attached files:
- requirements.md (text/markdown, 2048 bytes): /workspace/project/.agent-state/uploads/upload_abc/requirements.md
```

## 安全边界

上传文件只写入 `<stateRoot>/uploads/<uploadId>/<safeFileName>`。客户端文件名只保留安全 basename，消息引用不能提供绝对路径。

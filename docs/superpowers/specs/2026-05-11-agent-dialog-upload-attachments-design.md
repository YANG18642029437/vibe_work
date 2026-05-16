# Agent Dialog Upload / Attachments 设计

日期：2026-05-11  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`
- `docs/protocols/provider-capability.md`
- `docs/protocols/session-runtime.md`
- `docs/modules/agent-dialog/ARCHITECTURE.md`
- `docs/modules/web/FLOWS.md`

---

## 1. 背景

`agent-dialog` 当前已经在消息链路中预留了附件入口：

1. `POST /v1/sessions/:sessionId/messages` 的 `input.attachments` 允许传入数组。
2. `ProviderUserMessage` 已包含 `attachments?: unknown[]`。
3. runtime state 会把 attachments 写入消息历史。
4. Web 工作台工具栏已有附件按钮占位，并会根据 provider catalog 的 `capabilities.attachments` 决定是否展示。
5. Provider Catalog 当前把 `attachments=false` 作为真实状态返回。

这些入口还没有形成闭环：Web 不能真正上传文件，`agent-dialog` 没有上传 API 和文件落盘规则，provider 也没有稳定的附件输入协议。因此 Phase 2 需要先把附件作为跨模块协议补齐，再打开 provider capability。

## 2. 目标

1. 用户可以在 Web 工作台选择图片、文档或普通文件并上传到当前 session。
2. `agent-dialog` 提供 session 级 multipart upload API，把文件保存到受控目录。
3. 上传结果返回标准 `UploadedFile` 对象，后续消息通过 `input.attachments` 引用这些对象。
4. provider 第一版把附件转换成 coding agent 可读取的文件路径上下文。
5. 限制文件大小、文件数量、MIME、路径和清理策略，避免把上传能力变成任意文件写入。
6. Provider Catalog 在附件链路可用后把支持附件的 provider 标记为 `attachments=true`。

## 3. 非目标

1. 第一版不做 WebSocket 分片上传。
2. 第一版不做跨 session 附件复用。
3. 第一版不接入对象存储或远程 CDN。
4. 第一版不做完整多模态图片视觉输入映射。
5. 第一版不把上传文件写入用户 workspace 源码目录。
6. 第一版不支持上传目录，只支持一个或多个普通文件。
7. 第一版不让 control-plane 代理上传文件；上传属于 sandbox 内 `agent-dialog` 运行期能力。

## 4. 推荐方案

第一版采用“session upload + `.agent-state` 落盘 + 路径引用”的最小闭环：

```text
Web file input
  -> POST /v1/sessions/:sessionId/uploads multipart/form-data
    -> agent-dialog 校验 session、大小、文件名、MIME
      -> 写入 <stateRoot>/uploads/<uploadId>/<safeFileName>
      -> 返回 UploadedFile
  -> POST /v1/sessions/:sessionId/messages
    -> input.attachments: UploadedFile[]
      -> provider 把附件摘要和绝对路径注入给 Codex/Claude/fake
```

选择这个方案的原因：

1. coding agent 最需要的是“可以读取文件并基于文件修改项目”，路径引用比抽象二进制 payload 更直接。
2. `.agent-state` 跟随 OpenSandbox workspace volume 持久化，符合当前会话状态落盘策略。
3. 不污染用户项目目录，也不会让上传文件出现在 git status 中。
4. 后续仍可在 `UploadedFile` 上扩展 provider-native multimodal payload，不需要推翻协议。

备选方案不作为第一版：

1. 直接写入 workspace：agent 读取更直观，但容易污染源码、误提交用户上传文件。
2. 直接做 provider-native 多模态：图片能力更强，但 Codex/Claude 通道差异大，容易把 Phase 2 拉成大范围 provider 重构。

## 5. API 设计

### 5.1 上传文件

`POST /v1/sessions/:sessionId/uploads`

请求：

```http
Content-Type: multipart/form-data

file=<binary>
```

第一版字段约束：

| 字段 | 规则 |
|---|---|
| `file` | 必填，可重复出现 |
| 单文件大小 | 默认最大 10 MiB |
| 单次文件数 | 默认最大 5 个 |
| 文件名 | 使用 basename，移除路径分隔符和控制字符 |
| MIME | 接收常见图片、文本、JSON、Markdown、PDF、Office 文档和未知二进制；拒绝空文件和明显可执行文件扩展 |

响应：

```json
{
  "sessionId": "session_123",
  "uploads": [
    {
      "uploadId": "upload_01HX...",
      "fileName": "requirements.md",
      "mimeType": "text/markdown",
      "sizeBytes": 2048,
      "sha256": "a3d1...",
      "storage": {
        "kind": "agent_state",
        "relativePath": "uploads/upload_01HX.../requirements.md"
      },
      "createdAt": "2026-05-11T12:00:00.000Z"
    }
  ]
}
```

错误：

| 状态码 | code | 场景 |
|---:|---|---|
| 400 | `UPLOAD_FILE_REQUIRED` | 没有上传文件 |
| 400 | `UPLOAD_FILE_EMPTY` | 文件大小为 0 |
| 400 | `UPLOAD_FILE_TOO_LARGE` | 单文件超过限制 |
| 400 | `UPLOAD_TOO_MANY_FILES` | 单次文件数超过限制 |
| 400 | `UPLOAD_FILE_TYPE_REJECTED` | 明确拒绝的文件类型 |
| 404 | `SESSION_NOT_FOUND` | session 不存在 |
| 500 | `UPLOAD_WRITE_FAILED` | 落盘失败 |

### 5.2 发送带附件消息

`POST /v1/sessions/:sessionId/messages`

请求：

```json
{
  "input": {
    "text": "请根据这个文档修改项目",
    "attachments": [
      {
        "uploadId": "upload_01HX...",
        "fileName": "requirements.md",
        "mimeType": "text/markdown",
        "sizeBytes": 2048,
        "sha256": "a3d1...",
        "storage": {
          "kind": "agent_state",
          "relativePath": "uploads/upload_01HX.../requirements.md"
        },
        "createdAt": "2026-05-11T12:00:00.000Z"
      }
    ]
  }
}
```

消息接口必须把 `attachments` 从 `unknown[]` 收敛为 `UploadedFile[]` 校验。`agent-dialog` 发送给 provider 前，需要把每个附件解析为安全的绝对路径：

```text
absolutePath = path.join(stateRoot, attachment.storage.relativePath)
```

解析后必须验证：

1. `storage.kind` 必须为 `agent_state`。
2. `relativePath` 必须在 `uploads/` 下。
3. 归一化后的绝对路径必须仍在 `stateRoot/uploads` 内。
4. 文件必须存在，且实际 sha256 与附件对象一致。

校验失败时，消息返回 400，不进入 provider queue。

## 6. UploadedFile 协议

`UploadedFile` 是跨 `agent-dialog`、Web 和 provider 的稳定附件对象：

```ts
export interface UploadedFile {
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

字段说明：

| 字段 | 含义 |
|---|---|
| `uploadId` | 单个上传文件的稳定 ID，生成后不复用 |
| `fileName` | 用户可见文件名，只保留安全 basename |
| `mimeType` | 上传时检测或客户端提供的 MIME |
| `sizeBytes` | 落盘后的实际字节数 |
| `sha256` | 落盘内容 hash，用于消息引用校验 |
| `storage.kind` | 第一版固定为 `agent_state` |
| `storage.relativePath` | 相对 `stateRoot` 的路径，不允许绝对路径 |
| `createdAt` | ISO 时间戳 |

协议边界：

1. Web 只保存并回传 `UploadedFile`，不拼接本地路径。
2. provider 只接收经过 `agent-dialog` 校验后的附件上下文。
3. `UploadedFile` 不包含真实密钥、用户宿主机路径或 control-plane 内部路径。

## 7. 存储策略

上传文件写入：

```text
<stateRoot>/uploads/<uploadId>/<safeFileName>
```

规则：

1. `stateRoot` 来自 session 创建参数，OpenSandbox 模式下应位于 workspace volume 的 `.agent-state`。
2. 上传目录由 `agent-dialog` 创建，权限沿用当前进程权限。
3. 文件名只用于展示和辅助识别；真实隔离依赖 `uploadId` 子目录。
4. 同名文件不会覆盖，因为每次上传都有独立 `uploadId`。
5. `.agent-state/uploads` 必须被 workspace file tree 和后续 workspace watcher 默认忽略。

清理策略：

1. 第一版不做主动 TTL 删除，保证 session 恢复后消息历史里的附件仍可读取。
2. 删除 session 或清理 `.agent-state` 时自然删除上传文件。
3. 后续 Session Index / Metadata 阶段可以补充 orphan upload 清理。

## 8. Provider 转换

第一版 provider 不直接接收二进制内容，而是接收附件上下文文本。`agent-dialog` 在调用 provider 前生成：

```text
User attached files:
- requirements.md (text/markdown, 2048 bytes): /workspace/projects/demo/.agent-state/uploads/upload_01HX.../requirements.md
```

Codex、Claude 和 fake provider 都遵守同一规则：

1. 用户原始文本保持不变。
2. 附件摘要附加到 provider 输入中，提醒 agent 可以读取对应路径。
3. 对文本类小文件，第一版不自动内联内容，避免消息上下文膨胀。
4. provider 如果不支持附件，应该在 catalog 中标记 `attachments=false`，Web 不展示上传入口。

后续多模态扩展：

1. 图片可以在 provider 能力明确后转换为 provider-native image input。
2. PDF 和 Office 文档可以增加预提取文本缓存。
3. 大文件可以增加摘要或按需读取工具，但不属于第一版。

## 9. Web 交互

Web 工作台附件第一版行为：

1. `capabilities.attachments=true` 时展示附件按钮。
2. 点击附件按钮打开系统文件选择器。
3. 用户选择文件后，Web 立即调用 upload API。
4. 上传成功后在输入框附近展示附件 chip，包含文件名、大小和移除按钮。
5. 发送消息时，把已上传附件作为 `input.attachments` 一起提交。
6. 发送成功后清空当前输入框的附件列表。
7. 上传失败时保留输入文本，展示错误 toast，不把失败文件加入附件列表。

限制：

1. 不支持拖拽上传。
2. 不支持上传进度条，只显示上传中状态。
3. 不支持跨消息复用附件 chip。

## 10. Provider Catalog 调整

附件链路落地后，Provider Catalog 的 capability 需要从当前状态调整为：

| Provider | attachments | 说明 |
|---|---:|---|
| `codex` | true | 通过路径引用让 Codex 读取上传文件 |
| `claude` | true | 通过路径引用让 Claude 读取上传文件 |
| `fake` | true | 用于本地 smoke 和 UI 测试 |

如果后续某个 provider 运行环境不能访问 `stateRoot/uploads`，则该 provider 必须返回 `attachments=false`，避免 Web 展示不可用入口。

## 11. 安全边界

1. 上传 API 必须绑定已存在 session，不能脱离 session 写文件。
2. `sessionId` 只用于查找 runtime process，不能参与文件路径拼接。
3. 客户端传入的文件名不能包含路径语义。
4. 消息引用附件时只接受 upload API 返回过的 `UploadedFile` 形态。
5. `relativePath` 必须归一化并限制在 `stateRoot/uploads` 内。
6. 拒绝空文件、过大文件和明确可执行扩展。
7. 错误消息不得暴露宿主机敏感路径、密钥或内部 token。

## 12. 测试与验收

### agent-dialog

1. upload route：能上传一个文本文件并返回 `UploadedFile`。
2. upload route：文件写入 `<stateRoot>/uploads/<uploadId>/<safeFileName>`。
3. upload route：拒绝空文件、过大文件和超过数量限制。
4. upload route：文件名包含路径分隔符时会被安全清理。
5. message route：接受合法 `UploadedFile[]`。
6. message route：拒绝越界 `relativePath`。
7. provider input：带附件消息会生成附件路径摘要。
8. provider catalog：附件链路可用时三类 provider 返回 `attachments=true`。

### web

1. provider capability 为 true 时展示附件按钮。
2. 选择文件后调用 upload API。
3. 上传成功后展示附件 chip。
4. 发送消息时包含 `input.attachments`。
5. 发送成功后清空附件 chip。
6. 上传失败时显示错误，不发送失败附件。

### 手工 smoke

1. 启动 `agent-dialog`、`control-plane` 和 `web`。
2. 创建或打开一个 fake provider 项目。
3. 选择一个 Markdown 文件上传。
4. 发送“请读取附件并总结”。
5. 确认 fake provider 或测试 provider 能在事件流中看到附件路径摘要。
6. 使用 Codex/Claude provider 时，确认 agent 能读取该路径并基于内容回复。

## 13. 文档更新范围

实施阶段需要同步更新：

1. `docs/protocols/upload-attachment.md`：记录 `UploadedFile`、upload API 和 message attachments 契约。
2. `docs/protocols/README.md`：登记 Upload Attachment 协议。
3. `docs/modules/agent-dialog/FLOWS.md`：补充上传、校验、provider 转换流程。
4. `docs/modules/web/FLOWS.md`：补充附件按钮、上传、发送消息流程。
5. `docs/.ai/doc-index.yaml`：把 upload attachment 协议加入协议索引。
6. `README.md`：登记新增 spec、protocol 和验收入口。

## 14. 验收标准

1. Web 可以在支持附件的 provider 工作台上传文件并发送带附件消息。
2. `agent-dialog` 上传文件只落在 `<stateRoot>/uploads` 内。
3. `POST /messages` 只接受合法 `UploadedFile[]`，非法路径引用被拒绝。
4. provider 接收到的输入包含附件名称、MIME、大小和可读绝对路径。
5. Provider Catalog 根据实际支持情况返回 `attachments=true`。
6. 测试覆盖 upload route、message attachments 校验、provider 转换和 Web 上传发送链路。

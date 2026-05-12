# Workspace File Preview 协议

日期：2026-05-12
状态：当前事实

## 作用

Workspace File Preview 协议定义 Web 如何通过 agent-dialog 读取 workspace 文件的轻量只读预览。该协议只负责浏览器内预览，不负责文件编辑、git 操作或 runtime app 端口预览。

## API

### `GET /v1/sessions/:sessionId/workspace/files/preview`

Query:

| 字段 | 含义 |
|---|---|
| `path` | workspace 相对路径 |

响应 `kind` 允许值：

| 值 | 含义 |
|---|---|
| `code` | 源码或配置文件 |
| `markdown` | Markdown 文件 |
| `text` | 普通文本 |
| `image` | 图片 |
| `pdf` | PDF |
| `spreadsheet` | CSV 或 XLSX 表格摘要 |
| `document` | DOCX 正文摘要 |
| `binary` | 二进制，不直接预览 |
| `unsupported` | 已识别但第一版不支持 |

文本、代码和 Markdown 返回 UTF-8 内容，默认最多 256 KiB。CSV / XLSX 返回有限行列表格摘要，DOCX 返回纯文本正文摘要。无法解析或不支持的格式返回 `preview.type=unsupported` 和明确 `reason`。

### `GET /v1/sessions/:sessionId/workspace/files/raw`

用于 PDF 和图片内嵌预览。只允许可观测 workspace 路径，默认返回 `Content-Disposition: inline`。

## 安全边界

- Web 只能传 workspace 相对路径。
- agent-dialog 必须使用 `resolveWorkspacePath` 防止越界。
- `.git`、`.agent-state`、`node_modules` 和构建产物不允许预览。
- raw 文件有大小限制，超限返回错误。
- 不支持格式必须返回明确 reason，不返回乱码。

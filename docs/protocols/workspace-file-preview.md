# Workspace File Preview 协议

日期：2026-05-12
状态：当前实现
影响模块：`agent-dialog`、`web`

## 目标

Workspace 文件预览由 Web 直连 `agent-dialog` 完成，不经过 `control-plane`。协议分为两类能力：

- `preview`：返回结构化预览数据，用于源码、Markdown、文本、PDF 内嵌内容、CSV/XLSX 表格摘要、DOCX 文本摘要和不支持状态。
- `raw`：返回原始文件字节，用于图片等仍适合由浏览器直接按 URL 内嵌展示的文件。

这样可以避免 PDF、Excel 等二进制文件被当作 UTF-8 文本读取，导致乱码或解析失败。

## API

### `GET /v1/sessions/:sessionId/workspace/files/preview?path=<relativePath>`

请求：

- `sessionId`：`agent-dialog` session id。
- `path`：workspace 相对路径，禁止绝对路径和 `..` 越界。

响应核心结构：

```ts
interface WorkspaceFilePreview {
  path: string;
  name: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  modifiedAt: string;
  kind: "code" | "markdown" | "text" | "image" | "pdf" | "spreadsheet" | "document" | "binary" | "unsupported";
  language?: string;
  truncated: boolean;
  preview:
    | { type: "code" | "markdown" | "text"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "pdf"; contentBase64: string; encoding: "base64"; mimeType: "application/pdf"; maxBytes: number }
    | { type: "image"; url: string }
    | { type: "spreadsheet"; activeSheet: string | null; maxRows: number; maxColumns: number; sheets: SheetPreview[] }
    | { type: "document"; content: string; truncated: boolean }
    | { type: "unsupported"; reason: string; message: string };
}
```

表格预览默认限制：

- 最多 100 行。
- 最多 50 列。
- `.xlsx` 使用 `xlsx` 解析。
- `.csv` 使用轻量 CSV 解析。
- `.xls` 第一版返回明确不支持。

PDF 预览说明：

- agent-dialog 在 sandbox 内读取 PDF 字节，并通过 `contentBase64` 返回给 Web。
- Web 使用 PDF.js 将该内容渲染到工作台自己的 canvas 预览器，不再为 PDF 拼接 `raw` URL，也不再调用浏览器内置 PDF viewer。
- 默认最大内嵌 PDF 大小为 8 MiB，超过限制返回 `unsupported / too_large`。

### `GET /v1/sessions/:sessionId/workspace/files/raw?path=<relativePath>`

返回原始字节，并设置：

- `Content-Type`：按扩展名识别。
- `Content-Disposition`：图片、文本使用 `inline`，其他文件使用 `attachment`。

Web 用该接口内嵌图片，或作为后续下载入口。PDF 已由 `preview` API 直接携带内容。

## 安全边界

- 所有路径必须先经过 `resolveWorkspacePath`。
- `.git`、`node_modules`、`.agent-state` 等隐藏/内部目录继续沿用 workspace ignore 规则。
- Web 组件不直接拼接底层 URL，统一通过 `agent-dialog-client` 生成 raw URL。
- `control-plane` 只管理 session 和 sandbox 生命周期，不代理文件内容。

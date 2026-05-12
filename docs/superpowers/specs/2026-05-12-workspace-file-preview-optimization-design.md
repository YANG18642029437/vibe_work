# Workspace 文件预览优化设计

日期：2026-05-12
状态：设计已确认，待实施计划
关联模块：`apps/web`、`apps/agent-dialog`

## 1. 背景

当前工作台已经具备 workspace 文件树和文本读取能力：

- Web 中栏 `WorkspaceFilesPanel` 展示 `GET /v1/sessions/:sessionId/workspace/files` 返回的文件列表。
- 点击文件后，Web 调用 `GET /v1/sessions/:sessionId/workspace/files/read?path=...`。
- agent-dialog 当前按 UTF-8 文本读取文件，默认最多返回 256 KiB。
- Web 右栏 `RuntimePreviewPanel` 用 tab 展示运行预览和已打开文件，但文件内容只是 `<pre>` 原样文本。

这个能力可以完成基础查看，但还不能满足真实开发工作台的文件预览体验：

1. 源码文件缺少语言识别、语法高亮、行号和复制等只读查看器能力。
2. Markdown 文件只能看源码，不能切换渲染预览。
3. PDF、Word、Excel 等文档格式不能安全预览，直接按 UTF-8 读取会出现乱码或异常。

## 2. 目标

第一版目标是把工作空间文件查看升级为“轻量只读预览系统”，让用户和 AI 在同一个工作台里快速确认文件内容、生成结果和文档附件。

必须实现：

1. 对常见源码和配置文件做文件类型识别，展示对应语言的只读高亮。
2. Markdown 文件支持“预览 / 源码”切换。
3. PDF 支持浏览器内嵌预览，并在失败时提供降级入口。
4. CSV / Excel 支持前 N 行表格预览。
5. Word 支持正文文本预览。
6. 对未知二进制、大文件和不支持格式给出明确状态，不展示乱码。
7. 保留现有运行预览 tab，不破坏 runtime preview 的 iframe 行为。

不在第一版实现：

1. IDE 级代码补全、跳转、诊断或 LSP。
2. 在线编辑 Word / Excel / PDF。
3. 完整 Office 排版还原。
4. 任意大文件全量加载。
5. control-plane 代理 workspace 文件内容。运行期文件能力仍由 Web 直连 agent-dialog。

## 3. 推荐方案

采用混合方案：

- Web 负责轻量、浏览器友好的预览：源码高亮、Markdown 渲染、PDF iframe、图片、纯文本。
- agent-dialog 负责文件类型识别、安全边界、大小限制和必要的文档转换：CSV / Excel 表格摘要、Word 正文摘要、二进制识别。
- 当前 `readWorkspaceFile` 继续作为文本读取能力保留，新增 `previewWorkspaceFile` 作为文件预览入口。

这样可以复用 Web 现有依赖：

- `react-markdown`
- `remark-gfm`
- `rehype-highlight`
- `highlight.js`

同时避免把所有格式都压到前端处理。Office 类文件通常需要更强的文件解析和错误隔离，放在 sandbox 内 agent-dialog 处理更符合当前架构边界。

## 4. 用户体验

### 4.1 文件打开

用户点击 workspace 文件后：

1. Web 根据文件路径先打开或聚焦文件 tab。
2. Web 调用 agent-dialog 的 preview API。
3. 右侧文件 tab 根据返回的 `preview.kind` 渲染对应预览器。
4. 读取过程中 tab 内显示加载状态，失败时保留 tab 并展示错误说明。

### 4.2 源码和配置文件

源码文件包括但不限于：

- Java：`.java`
- TypeScript / JavaScript：`.ts`、`.tsx`、`.js`、`.jsx`
- JSON / YAML / XML / TOML / properties
- Shell、Dockerfile、SQL、HTML、CSS、Markdown 源码

预览行为：

- 展示语言名、文件大小、截断状态。
- 使用 highlight.js 做语法高亮。
- 展示行号。
- 支持复制当前预览内容。
- 超过上限时只展示前 N bytes，并显示“已截断”。

这里的“代码提示”限定为只读查看器能力，不包含补全、跳转或诊断。

### 4.3 Markdown 文件

Markdown tab 内提供两个模式：

- `预览`：使用 `react-markdown + remark-gfm + rehype-highlight` 渲染。
- `源码`：使用代码查看器展示 Markdown 原文。

默认打开 `预览`。当 Markdown 内容被截断时，预览顶部展示截断提示，避免用户误以为文档完整。

### 4.4 PDF

PDF 预览使用 agent-dialog 读取内容、浏览器渲染的混合方式：

- agent-dialog 在 sandbox 内读取 PDF 文件字节。
- preview API 返回 base64 PDF 内容、MIME 类型和大小上限。
- Web 使用 PDF.js 将返回内容渲染为工作台自己的 canvas 页面，不再调用浏览器内置 PDF viewer。
- 超过大小上限时返回明确的 `too_large` 状态，不通过 raw URL 降级展示。

第一版不做 PDF 文本抽取、服务端分页渲染或注释能力。

### 4.5 CSV / Excel

CSV / Excel 预览返回表格摘要：

- 默认最多展示前 100 行、前 50 列。
- 返回 sheet 列表，默认打开第一个 sheet。
- 单元格值统一转成字符串。
- 过大的 sheet 展示 `truncated=true`。
- 空表格展示空状态。

Excel 支持范围：

- `.xlsx` 作为第一优先级。
- `.xls` 可作为后续扩展，第一版允许返回“不支持旧格式”的明确状态。

### 4.6 Word

Word 预览返回正文文本摘要：

- `.docx` 作为第一优先级。
- 提取段落文本，按纯文本展示。
- 保留标题、段落和简单列表的换行。
- 图片、批注、复杂表格和样式不保证还原。
- `.doc` 可作为后续扩展，第一版允许返回“不支持旧格式”的明确状态。

## 5. 协议设计

### 5.1 新增 API

新增：

```text
GET /v1/sessions/:sessionId/workspace/files/preview?path=<relativePath>
```

继续沿用现有鉴权方式：

- Web 调用 `agent-dialog-client`。
- `accessToken` 仍由 `authInit` 处理。
- 路径必须是 workspace 相对路径。
- agent-dialog 继续使用 `resolveWorkspacePath` 防止越界。

### 5.2 响应结构

通用响应：

```ts
interface WorkspaceFilePreview {
  path: string;
  name: string;
  extension: string;
  mimeType?: string;
  sizeBytes: number;
  modifiedAt: string;
  kind:
    | "code"
    | "markdown"
    | "text"
    | "image"
    | "pdf"
    | "spreadsheet"
    | "document"
    | "binary"
    | "unsupported";
  language?: string;
  truncated: boolean;
  preview:
    | CodePreview
    | MarkdownPreview
    | TextPreview
    | ImagePreview
    | PdfPreview
    | SpreadsheetPreview
    | DocumentPreview
    | UnsupportedPreview;
}
```

源码 / Markdown / 文本：

```ts
interface CodePreview {
  type: "code";
  content: string;
  encoding: "utf-8";
  maxBytes: number;
}

interface MarkdownPreview {
  type: "markdown";
  content: string;
  encoding: "utf-8";
  maxBytes: number;
}

interface TextPreview {
  type: "text";
  content: string;
  encoding: "utf-8";
  maxBytes: number;
}
```

PDF / 图片：

```ts
interface PdfPreview {
  type: "pdf";
  contentBase64: string;
  encoding: "base64";
  mimeType: "application/pdf";
  maxBytes: number;
}

interface ImagePreview {
  type: "image";
  url: string;
  width?: number;
  height?: number;
}
```

表格：

```ts
interface SpreadsheetPreview {
  type: "spreadsheet";
  sheets: Array<{
    name: string;
    rows: string[][];
    rowCount?: number;
    columnCount?: number;
    truncated: boolean;
  }>;
  activeSheet: string;
  maxRows: number;
  maxColumns: number;
}
```

Word 文档：

```ts
interface DocumentPreview {
  type: "document";
  content: string;
  format: "docx" | "doc" | "unknown";
  truncated: boolean;
  maxChars: number;
}
```

不可预览：

```ts
interface UnsupportedPreview {
  type: "unsupported";
  reason:
    | "binary"
    | "too_large"
    | "unsupported_extension"
    | "parser_unavailable"
    | "parse_failed";
  message: string;
}
```

### 5.3 文件 bytes endpoint

PDF 和图片不适合塞进 JSON。新增只读 bytes endpoint：

```text
GET /v1/sessions/:sessionId/workspace/files/raw?path=<relativePath>
```

规则：

- 只允许读取通过 `isWorkspaceObservablePath` 的路径。
- 设置准确 `content-type`。
- 默认限制最大 raw 文件大小，避免浏览器加载超大文件。
- `Content-Disposition` 默认 `inline`，不强制下载。
- 禁止返回 `.env`、`.git`、`.agent-state`、`node_modules` 和构建产物。

## 6. Agent-dialog 设计

### 6.1 模块拆分

在 `apps/agent-dialog/src/workspace/` 下扩展：

- `workspace-file-types.ts`：扩展名、MIME、preview kind 和 language 映射。
- `workspace-file-preview.ts`：统一预览入口，调度文本、raw、表格和文档解析。
- `workspace-document-preview.ts`：Office 文档解析封装。
- `workspace-raw-files.ts`：PDF / 图片 raw 读取和响应头处理。

已有模块继续保留：

- `workspace-path.ts`：路径解析和越界保护。
- `workspace-ignore.ts`：可观测路径规则。
- `workspace-files.ts`：文件列表和文本读取。

### 6.2 解析依赖策略

第一版优先选择运行在 Node / sandbox 内的轻量解析：

- CSV：可先用内置轻量 parser，只覆盖逗号、引号和换行的常见规则。
- XLSX：引入成熟 xlsx 解析库，限制 sheet、行、列。
- DOCX：引入成熟 docx 文本提取库，只取正文文本。

如果依赖安装或运行环境不满足，preview API 必须返回 `parser_unavailable`，不能让整个请求崩溃。

### 6.3 安全和资源限制

必须保留现有路径安全规则：

- Web 只能传 workspace 相对路径。
- agent-dialog 解析后必须确认目标仍在 workspace 根目录内。
- `..`、绝对路径、Windows drive prefix、NUL 字符继续拒绝。
- 忽略 `.git`、`.agent-state`、`node_modules` 和常见构建产物。

新增资源限制：

- 文本预览默认最多 256 KiB。
- Markdown 和代码默认最多 256 KiB。
- DOCX 正文最多返回 200 KiB 字符。
- CSV / Excel 默认最多 100 行、50 列。
- raw 预览默认最大 10 MiB。
- 超限不报错，返回 `truncated=true` 或 `too_large`。

## 7. Web 设计

### 7.1 组件拆分

当前 `RuntimePreviewPanel` 已经同时承载运行预览和文件 tab。第一版可以保留外层，但拆出文件预览组件，避免继续膨胀：

- `components/preview/runtime-preview-panel.tsx`：保留外层 tab 和运行预览。
- `components/preview/workspace-file-preview.tsx`：根据 `WorkspaceFilePreview.kind` 分发渲染。
- `components/preview/code-file-preview.tsx`：代码高亮、行号、复制、截断提示。
- `components/preview/markdown-file-preview.tsx`：Markdown 预览 / 源码切换。
- `components/preview/document-file-preview.tsx`：PDF、表格、Word、unsupported 状态。

`WorkspaceFilesPanel` 仍负责文件树、最近变更和触发打开文件，不负责具体渲染。

### 7.2 Tab 行为

文件 tab 状态从当前的 `{ path, content, truncated, error }` 升级为：

```ts
interface OpenedPreviewFile {
  path: string;
  status: "loading" | "ready" | "failed";
  preview?: WorkspaceFilePreview;
  error?: string;
}
```

行为规则：

- 重复点击同一文件时聚焦已有 tab，并刷新 preview。
- 文件变更事件命中已打开文件时，标记“内容可能已变更”，允许用户手动刷新该 tab。
- 关闭当前文件 tab 后回到运行预览 tab。
- 移动端沿用当前 `Tabs` 三段式布局。

### 7.3 代码查看器

第一版代码查看器能力：

- 语言识别显示在头部。
- 使用 `highlight.js` 渲染 HTML。
- 行号独立列展示，横向滚动时不压缩代码。
- 复制按钮复制当前 preview 内容。
- 截断时显示提示。

不做：

- 文件编辑。
- 搜索替换。
- minimap。
- LSP。

### 7.4 Markdown 预览

Markdown 文件使用同一个 content：

- `预览`：`ReactMarkdown` 渲染。
- `源码`：复用代码查看器，language 为 `markdown`。

Markdown 渲染继续遵守安全边界：

- 不执行 HTML script。
- 不允许直接运行任意嵌入脚本。
- 链接打开新窗口时使用 `rel="noreferrer"`。

## 8. 错误处理

预览错误分层：

1. `FILE_NOT_FOUND`：文件已删除或路径不存在。
2. `INVALID_FILE_PATH`：路径非法或被 ignore 规则拒绝。
3. `UNSUPPORTED_PREVIEW`：格式不支持。
4. `PREVIEW_TOO_LARGE`：raw 或文档太大。
5. `PREVIEW_PARSE_FAILED`：解析器失败。

Web 不把这些错误展示成技术堆栈，而转成用户可理解文案：

- “文件已删除或不可读取”
- “该路径不允许预览”
- “当前格式暂不支持预览”
- “文件过大，请在 sandbox 内使用命令查看”
- “文档解析失败，可尝试下载或用命令查看”

## 9. 测试策略

### 9.1 Agent-dialog

新增单元测试：

- 扩展名到 `kind/language` 的映射。
- 文本、代码、Markdown 截断。
- 路径越界和 ignore 目录拒绝。
- CSV 表格解析和行列限制。
- unsupported / binary 返回明确 reason。
- raw endpoint 设置 content-type 和大小限制。

文档解析依赖可通过 fixture 覆盖：

- 小型 `.xlsx`。
- 小型 `.docx`。
- 无效 Office 文件。

### 9.2 Web

新增组件测试：

- 点击文件后调用 preview API 并打开 tab。
- Java 文件展示 language、行号和高亮容器。
- Markdown 默认预览，可切换源码。
- PDF 使用 iframe/object 展示。
- Spreadsheet 展示表格和截断提示。
- Unsupported 展示明确原因。
- 已打开文件失败时保留 tab。

### 9.3 回归验证

实施完成后至少运行：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
```

手工 smoke：

1. 创建或恢复一个项目 session。
2. 让 agent 创建 `.java`、`.md`、`.csv`、`.pdf`、`.docx`、`.xlsx` 样例文件。
3. 在文件树逐个打开，确认右侧 tab 展示正确格式。
4. 修改已打开文件后刷新，确认 preview 更新。
5. 打开未知二进制文件，确认不会乱码。

## 10. 实施顺序建议

后续实施计划建议分为 5 个阶段：

1. 定义 `WorkspaceFilePreview` 类型、文件类型映射和 preview API。
2. Web 文件 tab 状态升级，接入 preview API，保持现有文本文件可用。
3. 实现代码 / Markdown / PDF / 图片预览。
4. 实现 CSV / XLSX / DOCX 轻量预览和错误降级。
5. 补齐测试、runbook 和模块文档更新。

## 11. 验收标准

设计完成后的功能验收标准：

1. Java 文件不再以纯 `<pre>` 展示，而是显示 Java 语言、高亮和行号。
2. Markdown 文件默认打开渲染预览，并可切换源码。
3. PDF 文件能在右侧 tab 内嵌打开，失败时有降级入口。
4. CSV / XLSX 文件能看到有限行列表格。
5. DOCX 文件能看到正文文本摘要。
6. 未知二进制文件不会乱码，展示“不支持预览”的明确原因。
7. 现有运行预览 tab、文件树刷新、最近变更点击打开文件不回退。

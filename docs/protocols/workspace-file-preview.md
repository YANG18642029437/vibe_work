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
| `showHidden` | 可选，`true` 时允许预览隐藏文件或隐藏目录下的文件，例如 `.env`、`.vscode/settings.json`、`.agent-state/...` |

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

用于 PDF 和图片内嵌预览。只允许可观测 workspace 路径，默认返回 `Content-Disposition: inline`。当 preview 请求带 `showHidden=true` 时，返回的 raw URL 也必须保留 `showHidden=true`，否则隐藏文件会出现“列表可见但预览资源不可读”的不一致。

### `GET /v1/sessions/:sessionId/workspace/files`

文件树列表接口按目录懒加载，默认只返回 workspace 根目录的一层直接子项。Web 展开目录时再次请求该目录的一层内容，避免 `node_modules/`、`dist/`、`build/` 等大目录一次性递归拖垮文件树。

| 字段 | 含义 |
|---|---|
| `path` | 可选，workspace 相对目录路径；未传时表示根目录 |
| `showHidden` | 可选，`true` 时展示点开头文件和目录，包括 `.agent-state/` |
| `maxDepth` | 可选，调试/兼容用，默认 `1`，表示从 `path` 开始向下返回几层 |
| `maxEntries` | 可选，单次请求最多返回条目数；超过时响应 `truncated=true` |

默认不展示隐藏文件和隐藏目录。开启后会展示 `.env`、`.gitignore`、`.github/`、`.vscode/`、`.agent-state/` 等隐藏项，但依旧不展示任意层级的 `.git/`。`node_modules/`、`dist/`、`build/` 是可见目录，允许按需展开和预览单个文件；它们不会被根目录请求递归展开。

遍历规则必须按层级推进，并且只在同级目录内排序：普通路径优先、隐藏路径靠后、同组按路径排序。禁止全局 path 排序或深度优先递归，否则 `.agent-state/codex/.tmp/plugins` 这类深层大目录会在达到列表上限前把 `session.json`、`runtime-configs/` 等同级内容挤出列表。

## 安全边界

- Web 只能传 workspace 相对路径。
- agent-dialog 必须使用 `resolveWorkspacePath` 防止越界。
- 默认文件树和预览不展示/读取点开头路径。
- `showHidden=true` 允许读取普通隐藏文件和 `.agent-state/` 下的文件。
- `.git` 不允许展示或预览。
- `node_modules` 和构建产物目录允许展示与按需展开；预览仍按单文件大小和类型限制处理。
- raw 文件有大小限制，超限返回错误。
- 不支持格式必须返回明确 reason，不返回乱码。

## Web 配置

“新标签页”里的 `Agent Dialog 设置` 提供 `显示隐藏文件和文件夹` 开关。Web 将配置保存为 agent-dialog runtime config：

```json
{
  "configType": "agent-dialog.workspace",
  "configData": {
    "configKey": "workspace-files",
    "showHiddenFiles": true
  },
  "restorePolicy": "inject_on_sandbox_create"
}
```

保存后 Web 调用统一 runtime config 同步接口，把该配置同步到 control-plane / 数据库。文件树、preview 和 raw 请求都需要读取这个开关并传递 `showHidden=true`。

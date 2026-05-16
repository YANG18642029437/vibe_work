# Workspace File Preview 协议

日期：2026-05-12
状态：当前事实

## 作用

Workspace File Preview 协议定义 Web 如何通过 agent-dialog 读取和管理 workspace 文件。该协议负责浏览器内文件树、预览和基础文件 mutation，不负责 git 操作或 runtime app 端口预览。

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

## Workspace File Mutation API

所有 mutation 接口都以 agent-dialog session 为边界，只接受 workspace 相对路径。成功后 agent-dialog 会记录 `file_changed` 事件，Web 需要刷新文件树、文件预览和 changed files。

### `PUT /v1/sessions/:sessionId/workspace/files`

保存已存在的 UTF-8 文本文件。

```json
{
  "path": "src/App.tsx",
  "content": "export const App = () => null\n",
  "encoding": "utf-8"
}
```

### `POST /v1/sessions/:sessionId/workspace/files`

新建文本文件。父目录必须存在，默认不覆盖已有文件。

```json
{
  "path": "src/NewFile.ts",
  "content": "",
  "overwrite": false
}
```

### `POST /v1/sessions/:sessionId/workspace/directories`

新建目录。支持创建多级目录，但仍受 workspace 边界和隐藏文件规则约束。

```json
{
  "path": "src/components"
}
```

### `PATCH /v1/sessions/:sessionId/workspace/files/move`

在同一 workspace 内移动或重命名文件/目录。

```json
{
  "fromPath": "src/old.ts",
  "toPath": "src/new.ts",
  "overwrite": false
}
```

### `DELETE /v1/sessions/:sessionId/workspace/files`

删除文件或目录。删除非空目录时 Web 必须传 `recursive=true` 且先让用户确认。

```json
{
  "path": "src/old.ts",
  "recursive": false
}
```

### `POST /v1/sessions/:sessionId/workspace/files/upload`

上传一个或多个文件到目标目录。

Query:

| 字段 | 含义 |
|---|---|
| `directory` | 可选，上传目标目录；未传表示 workspace 根目录 |
| `overwrite` | 可选，`true` 时允许覆盖同名文件 |
| `showHidden` | 可选，`true` 时允许上传到隐藏目录 |

Body 使用 `multipart/form-data`，文件字段名为 `files`。

### Mutation 响应

创建、保存、重命名和上传返回文件条目：

```json
{
  "path": "src/App.tsx",
  "name": "App.tsx",
  "type": "file",
  "sizeBytes": 123,
  "modifiedAt": "2026-05-16T12:00:00.000Z"
}
```

删除返回：

```json
{
  "path": "src/App.tsx",
  "deleted": true
}
```

上传返回：

```json
{
  "files": [
    {
      "path": "src/notes.md",
      "name": "notes.md",
      "type": "file",
      "sizeBytes": 8,
      "modifiedAt": "2026-05-16T12:00:00.000Z"
    }
  ]
}
```

### Mutation 错误码

| code | HTTP | 含义 |
|---|---:|---|
| `INVALID_FILE_PATH` | 400 | 路径非法、越界、隐藏路径未授权或 `.git/` 路径 |
| `PARENT_DIRECTORY_NOT_FOUND` | 400 | 父目录不存在 |
| `WORKSPACE_TARGET_IS_DIRECTORY` | 400 | 目标是目录但请求要求文件 |
| `WORKSPACE_ROOT_DELETE_FORBIDDEN` | 400 | 禁止删除 workspace 根目录 |
| `NO_FILES_UPLOADED` | 400 | 上传请求没有文件 |
| `FILE_NOT_FOUND` | 404 | 目标不存在 |
| `WORKSPACE_FILE_EXISTS` | 409 | 目标已存在且未允许覆盖 |
| `DIRECTORY_NOT_EMPTY` | 409 | 删除非空目录但未递归 |
| `WORKSPACE_FILE_TOO_LARGE` | 413 | 文本写入超过大小限制 |

## 安全边界

- Web 只能传 workspace 相对路径。
- agent-dialog 必须使用 `resolveWorkspacePath` 防止越界。
- 默认文件树和预览不展示/读取点开头路径。
- `showHidden=true` 允许读取和操作普通隐藏文件与 `.agent-state/` 下的文件。
- `.git` 不允许展示、预览或 mutation。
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

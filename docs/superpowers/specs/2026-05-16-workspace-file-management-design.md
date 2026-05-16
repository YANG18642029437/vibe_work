# Workspace 文件管理需求设计

日期：2026-05-16  
状态：已实施（2026-05-16）  
关联模块：`apps/agent-dialog`、`apps/web`  
关联文档：

- `docs/protocols/workspace-file-preview.md`
- `docs/protocols/workspace-observability.md`
- `docs/superpowers/specs/2026-05-12-workspace-file-preview-optimization-design.md`
- `docs/superpowers/specs/2026-05-16-workbench-permission-files-preview-polish-design.md`

---

## 1. 背景

当前工作台已经具备 workspace 文件树、文件预览、隐藏文件展示开关和目录折叠能力，但文件区仍偏只读。用户希望文件树接近 IDE / Coze workbench 的基础文件管理体验，在左侧 workspace 中直接完成常用操作：

1. 右键文件或文件夹展示操作菜单。
2. 支持把文件引用到当前对话。
3. 支持新建文件、新建文件夹、上传、重命名、复制路径和删除。
4. 支持打开文件后直接修改并保存。
5. 文件夹默认折叠，文件夹优先于文件展示。

该需求仍属于 agent-dialog 直连 workspace 的能力，不引入 control-plane 文件代理；control-plane 只负责 session/sandbox 生命周期和配置同步。

## 2. 第一版目标

1. Web 文件树提供文件和目录右键菜单。
2. Web 文件树顶部提供快捷操作按钮：上传、新建文件、新建文件夹、刷新、全部折叠。
3. 文本类文件支持打开、编辑、保存、取消编辑。
4. 文件和目录支持新建、重命名、删除、上传。
5. 文件和目录支持复制 workspace 相对路径。
6. 文件或目录支持“引用到对话”，把路径和必要摘要插入当前对话输入区。
7. 所有写操作由 Web 调用 agent-dialog，agent-dialog 在 sandbox workspace 内执行。
8. 写操作完成后刷新文件树、文件预览和 workspace changed files 状态。
9. 延续现有隐藏文件策略：默认隐藏点开头路径，开启设置后允许展示和操作 `.agent-state/` 等隐藏项，但 `.git/` 始终不可操作。

## 3. 非目标

1. 不实现完整 IDE 编辑器能力，例如多光标、语言服务、格式化、跳转定义和冲突合并。
2. 不支持二进制文件在线编辑；图片、PDF、压缩包等只支持预览、上传、下载或删除。
3. 不实现拖拽排序；文件树按“文件夹优先、文件其次，同组按名称排序”展示。
4. 不支持跨 sandbox、跨项目或跨用户复制粘贴。
5. 不支持直接修改 `.git/` 目录。
6. 不在第一版引入复杂权限系统；仍沿用当前 session 的 workspace 访问边界。
7. 不新增 control-plane 文件读写接口。

## 4. 用户界面需求

### 4.1 文件树布局

文件树保持左侧 `Workspace` 面板形态：

- 根节点展示 workspace 名称和路径摘要。
- 所有目录默认收起。
- 展开目录时懒加载该目录一层内容。
- 同级内容排序规则为：目录在上、文件在下；普通项在上、隐藏项在下；同组按文件名自然排序。
- 开启“显示隐藏文件和文件夹”后，展示 `.env`、`.github/`、`.vscode/`、`.agent-state/` 等隐藏项。
- `.git/` 不展示，不参与操作。

### 4.2 顶部工具栏

文件树顶部提供以下按钮：

| 操作 | 作用 | 适用范围 |
|---|---|---|
| 刷新 | 重新拉取当前展开状态下的目录内容 | 全局 |
| 上传 | 上传文件到当前选中目录；未选中目录时上传到根目录 | 全局 |
| 新建文件 | 在当前选中目录或根目录创建文件 | 全局 |
| 新建文件夹 | 在当前选中目录或根目录创建目录 | 全局 |
| 全部折叠 | 收起所有展开目录 | 全局 |

工具栏按钮使用图标按钮，hover 展示 tooltip；按钮不使用大段说明文字。

### 4.3 右键菜单

右键文件或文件夹打开菜单：

| 操作 | 文件 | 文件夹 | 说明 |
|---|---|---|---|
| 引用到对话 | 支持 | 支持 | 把 workspace 相对路径插入当前输入区；文件可附带名称和类型，文件夹只引用路径 |
| 新建文件 | 不显示 | 支持 | 在该文件夹下创建 |
| 新建文件夹 | 不显示 | 支持 | 在该文件夹下创建 |
| 上传 | 不显示 | 支持 | 上传到该文件夹 |
| 重命名 | 支持 | 支持 | 同目录内改名 |
| 复制路径 | 支持 | 支持 | 复制 workspace 相对路径 |
| 删除 | 支持 | 支持 | 二次确认后删除 |

根目录空白区域右键时只展示：新建文件、新建文件夹、上传、复制根路径。

### 4.4 文件编辑

打开 `code`、`markdown`、`text` 类型文件时，预览区提供编辑模式：

- 默认只读展示。
- 点击“编辑”后进入文本编辑态。
- 编辑态提供“保存”和“取消”。
- 保存成功后回到只读态，并刷新文件树和 changed files。
- 保存失败时保留编辑内容并展示错误。
- 若文件超过编辑大小上限，只允许只读预览。
- 二进制、图片、PDF、表格和文档摘要不提供编辑按钮。

第一版使用轻量 textarea 或现有代码展示组件扩展，不要求接入 Monaco。

## 5. agent-dialog API 需求

所有接口继续以 session 为边界：

```text
/v1/sessions/:sessionId/workspace/files
```

### 5.1 写入文本文件

```http
PUT /v1/sessions/:sessionId/workspace/files
Content-Type: application/json
```

请求：

```json
{
  "path": "src/App.tsx",
  "content": "string",
  "encoding": "utf-8"
}
```

响应：

```json
{
  "path": "src/App.tsx",
  "sizeBytes": 1234,
  "modifiedAt": "2026-05-16T12:00:00.000Z"
}
```

约束：

- `path` 必须是 workspace 相对路径。
- 仅支持 UTF-8 文本写入。
- 不允许写入目录。
- 不允许越界、绝对路径、Windows drive path 或 NUL 字符。
- 不允许写入 `.git/`。
- 默认不允许写入隐藏路径；当 Web 明确传 `showHidden=true` 且用户开启隐藏文件展示时，允许普通隐藏路径和 `.agent-state/`。

### 5.2 新建文件

```http
POST /v1/sessions/:sessionId/workspace/files
Content-Type: application/json
```

请求：

```json
{
  "path": "src/new-file.ts",
  "content": "",
  "overwrite": false
}
```

约束：

- 父目录必须存在。
- `overwrite=false` 时目标已存在返回冲突。
- 第一版不自动创建多级父目录；创建多级目录由“新建文件夹”完成。

### 5.3 新建文件夹

```http
POST /v1/sessions/:sessionId/workspace/directories
Content-Type: application/json
```

请求：

```json
{
  "path": "src/components"
}
```

约束：

- 目标已存在返回冲突。
- 支持创建一级或多级目录，但仍受 workspace 边界和隐藏路径规则限制。

### 5.4 重命名

```http
PATCH /v1/sessions/:sessionId/workspace/files/move
Content-Type: application/json
```

请求：

```json
{
  "fromPath": "src/old.ts",
  "toPath": "src/new.ts",
  "overwrite": false
}
```

约束：

- 第一版只支持同 workspace 内移动或重命名。
- 默认不覆盖已有文件。
- 重命名目录时必须整体移动目录树。

### 5.5 删除

```http
DELETE /v1/sessions/:sessionId/workspace/files
Content-Type: application/json
```

请求：

```json
{
  "path": "src/old.ts",
  "recursive": false
}
```

约束：

- 删除文件时 `recursive=false`。
- 删除非空目录必须 `recursive=true`，Web 必须二次确认。
- 不允许删除 workspace 根目录。
- 不允许删除 `.git/`。

### 5.6 上传

```http
POST /v1/sessions/:sessionId/workspace/files/upload
Content-Type: multipart/form-data
```

字段：

| 字段 | 含义 |
|---|---|
| `directory` | 上传目标目录，workspace 相对路径 |
| `files` | 一个或多个文件 |
| `overwrite` | 是否覆盖同名文件，默认 `false` |

第一版支持多文件上传，不支持上传文件夹。上传完成后返回成功文件列表和失败文件列表。

## 6. Web 数据流

```text
用户点击/右键操作
  -> Web 调用 agent-dialog workspace file API
  -> agent-dialog 校验路径并执行文件操作
  -> agent-dialog 返回操作结果
  -> Web 刷新当前目录、文件预览、changed files
  -> 如当前打开文件被删除或重命名，更新或关闭对应 tab
```

特殊处理：

- 保存当前打开文件后，当前 tab 内容立即更新为最新内容。
- 重命名当前打开文件后，tab 的路径和标题同步更新。
- 删除当前打开文件后，关闭该文件 tab，并展示文件已删除提示。
- 上传文件后，如果上传目标目录已展开，直接刷新该目录。

## 7. 错误处理

| 场景 | Web 表现 | API 语义 |
|---|---|---|
| 目标已存在 | 展示冲突提示，允许用户改名或取消 | `409 conflict` |
| 路径非法 | 展示路径非法提示 | `400 bad_request` |
| 越界路径 | 展示无法访问提示 | `403 forbidden` |
| 文件过大 | 只读展示或阻止保存 | `413 payload_too_large` |
| 二进制编辑 | 不展示编辑入口 | `415 unsupported_media_type` |
| 删除非空目录未确认 | 提醒需要确认递归删除 | `409 directory_not_empty` |
| 文件不存在 | 刷新文件树并展示已不存在 | `404 not_found` |

错误信息需要面向用户可读，同时保留 `code` 方便 Web 分支处理。

## 8. 安全与边界

1. agent-dialog 必须复用 `resolveWorkspacePath`，所有写操作不得手写路径拼接。
2. 所有接口必须使用 workspace 相对路径。
3. `.git/` 始终不可展示、不可读取、不可上传覆盖、不可重命名、不可删除。
4. `.agent-state/` 只有在用户开启隐藏文件展示后才可展示和操作。
5. `.agent-state/`、`.skills/`、依赖目录和构建产物即使允许操作，也必须依赖 Git 治理 skill 约束不进入提交。
6. 上传和文本写入设置大小上限，避免浏览器和 agent-dialog 内存被大文件拖垮。
7. 删除目录必须二次确认；删除 workspace 根目录直接拒绝。

## 9. 验收标准

1. 文件树初始状态下所有目录关闭，目录排在文件上方。
2. 右键文件展示：引用到对话、重命名、复制路径、删除。
3. 右键文件夹展示：引用到对话、新建文件、新建文件夹、上传、重命名、复制路径、删除。
4. 新建文件后，文件出现在目标目录中，点击可打开编辑。
5. 新建文件夹后，目录出现在目标目录中，默认收起。
6. 编辑文本文件保存成功后，重新打开能看到最新内容。
7. 重命名文件后，旧路径不可打开，新路径可打开。
8. 删除文件或目录前有确认；确认后文件树刷新。
9. 上传文件后，文件树刷新并可预览支持的文件类型。
10. 复制路径得到 workspace 相对路径，不包含宿主机绝对路径。
11. 引用到对话会把路径插入当前对话输入区，不自动发送消息。
12. 试图操作 `.git/` 或越界路径会被拒绝。

## 10. 测试策略

### agent-dialog

- 路径安全测试：越界、绝对路径、Windows drive path、NUL 字符、`.git/`。
- 写文件测试：UTF-8 保存、目标目录不存在、目标是目录、文件过大。
- 新建测试：创建文件、创建目录、目标冲突。
- 移动测试：文件重命名、目录重命名、目标冲突。
- 删除测试：文件删除、空目录删除、非空目录递归删除、根目录拒绝。
- 上传测试：单文件、多文件、冲突、大小限制。

### Web

- 文件树菜单渲染测试：文件、文件夹、根目录空白区域。
- 编辑流程测试：编辑、保存成功、保存失败、取消编辑。
- 操作后刷新测试：新建、重命名、删除、上传后刷新对应目录。
- 隐藏文件开关测试：默认隐藏，开启后显示并传 `showHidden=true`。
- 当前打开文件联动测试：重命名更新 tab，删除关闭 tab。

## 11. 实施顺序建议

1. agent-dialog 新增 workspace file mutation 服务和路由测试。
2. Web agent-dialog client 增加 mutation 方法。
3. 文件预览区增加文本编辑和保存。
4. 文件树增加右键菜单、新建、重命名、删除和复制路径。
5. 增加上传能力。
6. 增加“引用到对话”能力。
7. 补齐文档、runbook 和 smoke 验收。

## 12. 自审记录

1. 文档没有保留未决占位内容。
2. 第一版范围聚焦 workspace 文件管理，没有扩大到完整 IDE。
3. 写操作继续走 agent-dialog，符合当前 runtime 边界。
4. 隐藏文件、`.agent-state/` 和 `.git/` 规则与现有 workspace 预览协议一致。
5. 验收标准覆盖截图中的菜单能力和此前提出的文件修改需求。

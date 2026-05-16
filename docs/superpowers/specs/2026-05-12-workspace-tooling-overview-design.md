# Workspace 工具体系总览设计

日期：2026-05-12  
状态：设计已确认，待拆分实施计划  
关联模块：`apps/web`、`apps/agent-dialog`、`apps/control-plane`

关联子设计：

- `docs/superpowers/specs/2026-05-12-workspace-version-control-design.md`：版本管理实现设计。
- `docs/superpowers/specs/2026-05-12-workspace-file-preview-optimization-design.md`：文件预览优化设计。

关联参考图：

- `docs/assets/web/2026-05-12-coze-workbench-new-tab-reference.png`：Coze Code 工作台“新标签页”工具导航参考。
- `docs/assets/web/2026-05-12-coze-version-control-reference.png`：Coze Code 工作台“版本控制”页面参考。

---

## 1. 背景

当前工作台已经具备 Agent Dialog、workspace 文件树、运行预览、文件预览、session metadata、process queue 和 workspace observability。继续扩展时，如果每个能力都散落在对话区、右侧 preview 或临时按钮里，用户很难形成稳定的工作流，也不利于后续 AI 理解“这个项目有哪些开发工具”。

因此需要一个总览设计，把工作台要逐步具备的工具能力先按产品结构定下来。这个总览不深入每个工具的内部实现细节，而是说明入口、职责、能力范围、分阶段落地顺序和跨模块边界。复杂工具再单独拆子 spec，例如版本管理。

## 2. 总目标

工作台需要形成一个 Coze Code 风格的开发工具系统：

1. 点击顶部“新标签页”进入工具总览页。
2. 总览页按 `开发工具`、`集成服务`、`托管` 三类组织入口。
3. 第一轮重点覆盖 `预览`、`编辑器`、`终端`、`版本控制`、`集成管理`。
4. 每个工具有稳定 id、入口、状态、权限边界和后续扩展位。
5. 工具能力尽量运行在 sandbox 内的 `agent-dialog`，control-plane 不代理 workspace 细节。
6. 所有工具都服务于 AI 开发闭环：看结果、看代码、跑命令、管变更、接入外部服务。

## 3. 非目标

1. 不在本 spec 内详细设计每个工具的所有 API；复杂工具用子 spec。
2. 不一次性实现完整 IDE、CI/CD、云资源管理和插件市场。
3. 不把 control-plane 扩成代码仓库、终端代理或文件内容服务。
4. 不引入多租户权限、团队协作审批和远程 Git 凭证管理。
5. 不把“新标签页”做成营销页或说明页，它是工作台工具入口。

## 4. 信息架构

### 4.1 新标签页

用户点击“新标签页”后，主工作区打开 `tool-hub` tab。这个页面作为项目内工具导航：

| 分类 | 定位 | 第一轮工具 |
|---|---|---|
| 开发工具 | 写代码、看文件、跑命令、管理版本 | 预览、编辑器、终端、版本控制 |
| 集成服务 | 管理项目运行依赖的外部服务和配置 | 集成管理、环境变量、数据库、对象存储 |
| 配置 | 管理 agent-dialog 在当前工作区内的运行行为 | Agent Dialog 设置 |
| 托管 | 面向上线、观测、资源使用的能力 | 部署、日志、数据分析、用量管理 |

第一轮真正进入实施范围的是：

1. `preview`：运行预览和端口发现入口。
2. `editor`：workspace 文件查看、代码高亮、Markdown / Office 预览入口。
3. `terminal`：sandbox 命令行入口。
4. `version-control`：Git 仓库、状态、diff2html 渲染的 diff、提交历史入口。
5. `integration-management`：集成服务总入口，用于后续接入 API key、数据库、对象存储等。
6. `agent-dialog-settings`：agent-dialog 工作区设置入口，第一版提供“显示隐藏文件和文件夹”开关。

### 4.2 工具卡片模型

```ts
interface WorkspaceToolDefinition {
  id: string;
  category: "development" | "integration" | "configuration" | "hosting";
  title: string;
  description: string;
  icon: string;
  status: "available" | "coming_soon" | "disabled";
  openMode: "tab" | "panel";
  tabType?: string;
  dependsOn?: string[];
}
```

工具状态含义：

| 状态 | 含义 |
|---|---|
| `available` | 当前项目可打开并具备最小可用能力 |
| `coming_soon` | 已进入工具体系，但还没有实现可操作页面 |
| `disabled` | 当前 runtime、配置或权限不满足，展示原因 |

## 5. 工具清单

### 5.1 预览

定位：让用户快速看到项目运行结果、端口、预览 URL 和访问状态。

需要实现：

1. 展示 sandbox 内发现的 HTTP 端口。
2. 支持打开运行预览 iframe。
3. 支持手动刷新端口发现结果。
4. 展示预览 URL、连接状态和最近错误。
5. 后续支持多预览 tab，例如前端服务、API 文档、storybook。

模块边界：

| 模块 | 职责 |
|---|---|
| `agent-dialog` | 发现端口、返回 preview endpoint、暴露 browser API |
| `web` | 渲染预览 tab、iframe、刷新和错误状态 |
| `control-plane` | 提供 sandbox endpoint 和 runtime token，不代理端口扫描 |

关联已有设计：`2026-05-08-post-yepanywhere-runtime-closure-design.md`、`2026-05-12-workspace-file-preview-optimization-design.md`。

### 5.2 编辑器

定位：提供 workspace 文件阅读和轻量开发查看能力。第一版不是完整 IDE，而是稳定的只读/轻编辑入口。

需要实现：

1. 文件树展示默认隐藏点开头文件/目录、`.git`、依赖目录和构建产物。
2. 用户可在“新标签页 > Agent Dialog 设置”开启 `显示隐藏文件和文件夹`，开启后展示 `.env`、`.gitignore`、`.github/`、`.vscode/`、`.agent-state/` 等隐藏项。
3. 文件夹支持点击折叠/展开，折叠后隐藏该目录下的所有子项。
4. 源码文件高亮，支持 Java、TypeScript、JavaScript、JSON、YAML、Shell、SQL、HTML、CSS 等。
5. Markdown 支持源码和预览切换。
6. PDF、Word、Excel 支持轻量只读预览。
7. 文件过大、未知二进制、读取失败时有明确状态。
8. 后续扩展轻量编辑、保存、搜索和 diff 对比。

模块边界：

| 模块 | 职责 |
|---|---|
| `agent-dialog` | 文件列表、文件读取、preview 类型识别、文档摘要转换 |
| `web` | 文件 tab、代码高亮、Markdown 渲染、表格 / 文档预览 |
| `control-plane` | 不参与文件内容读取 |

关联已有设计：`2026-05-12-workspace-file-preview-optimization-design.md`。

### 5.3 终端

定位：提供 sandbox 内命令行能力，让用户和 AI 可以验证项目、安装依赖、查看日志和运行脚本。

需要实现：

1. 底部 `终端 / 控制台 / 输出` 面板提供常驻 terminal 入口。
2. 点击工具总览里的终端入口时，打开 terminal tab，把底部终端放大展示。
3. 底部终端和 terminal tab 共享同一个 terminal session，不创建第二个 shell。
4. 在 workspace 根目录启动 shell。
5. 支持 stdout / stderr 流式输出。
6. 支持输入命令、终止进程、清屏和重连。
7. 展示当前工作目录、进程状态和退出码。
8. 命令执行受 runtime token 保护。
9. 后续支持多终端、命令历史和常用脚本快捷运行。

模块边界：

| 模块 | 职责 |
|---|---|
| `agent-dialog` | 创建 shell process、WebSocket/SSE 流、进程终止 |
| `web` | terminal UI、输入输出、重连状态 |
| `control-plane` | 不代理终端流，只负责 sandbox 生命周期 |

第一版注意事项：

1. terminal 与 Agent Dialog provider process 分离，避免互相抢占状态。
2. 命令默认限定在 workspace 内启动，但允许用户 `cd` 到 sandbox 内其他可访问路径。
3. 输出需要限流和滚动缓存，避免大日志拖垮浏览器。

### 5.4 版本控制

定位：管理 workspace 内 Git 仓库，让用户知道 AI 改了什么，并把复杂 Git 操作交给 AI 执行。

需要实现：

1. workspace 初始化后默认创建 Git 仓库。
2. 默认 `.gitignore` 包含 `.agent-state/`。
3. 展示分支、HEAD、clean / dirty 状态。
4. 展示 changed files、staged / unstaged、untracked。
5. 支持使用 diff2html 查看单文件 diff。
6. 支持查看最近提交历史。
7. 对 commit、push / pull、remote 管理、branch checkout、merge、rebase 和 conflict resolution，不在 UI 里做复杂操作面板，而是提供“交给 AI 处理”的任务入口。
8. 支持在版本管理页补充远程 Git 地址和凭证状态；远程操作仍由 AI 执行。

详细设计见：`docs/superpowers/specs/2026-05-12-workspace-version-control-design.md`。

### 5.5 集成管理

定位：统一管理项目运行、AI 调用和部署需要的外部集成。第一版先做入口和配置模型，不急着接完整云服务生态。

需要实现：

1. 集成管理 tab，展示当前项目可配置的集成类型。
2. 环境变量管理：展示 key、来源、是否 secret、是否注入 runtime。
3. API key 管理：只显示脱敏状态，不在 Web 明文回显 secret。
4. 数据库连接预留配置项：记录连接类型、连接状态、用途说明。
5. 对象存储预留资源项：记录 bucket / endpoint / credential 状态。
6. 集成状态可被 Agent Dialog 能力目录读取，用于提示 AI 当前可用资源。
7. 后续扩展 Secret 写入 Kubernetes Secret / OpenSandbox 环境注入策略。

模块边界：

| 模块 | 职责 |
|---|---|
| `web` | 集成管理页面、表单、脱敏展示 |
| `control-plane` | 项目级集成配置元数据、secret 引用，不直接暴露明文 |
| `agent-dialog` | 读取 runtime 已注入配置和能力目录，不保存长期 secret |

第一版注意事项：

1. Secret 不写入仓库，不写入 `.agent-state` 明文。
2. 本地开发只从 `.env.<service>` 读取，不再使用根 `.env`；文档必须强调不可提交。
3. 集成管理先解决“项目知道自己接了什么”，再解决完整连接测试和资源创建。

### 5.6 Agent Dialog 设置

定位：承载 agent-dialog 的工作区级配置，避免把运行态偏好散落在文件面板或临时按钮里。

第一版配置：

1. `显示隐藏文件和文件夹`：关闭时文件树不展示点开头路径；开启时展示 `.env`、`.gitignore`、`.github/`、`.vscode/`、`.agent-state/` 等隐藏项。
2. 该配置保存为 runtime config：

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

3. Web 保存后立即调用 runtime config 统一同步接口，确保数据库保存当前工作区偏好。
4. 文件列表、文件 preview 和 raw 资源请求都需要透传 `showHidden=true`，避免列表可见但文件不可读。

## 6. Tab 与路由模型

新增或稳定以下 tab：

```ts
type WorkspaceTab =
  | AgentDialogTab
  | ToolHubTab
  | RuntimePreviewTab
  | WorkspaceFileTab
  | TerminalTab
  | VersionControlTab
  | IntegrationManagementTab;
```

建议规则：

1. “新标签页”打开或聚焦 `ToolHubTab`。
2. 工具卡片点击后打开对应工具 tab。
3. 同一工具默认单例 tab，文件预览可以多 tab。
4. tab 状态写入 Web 内存即可；是否长期恢复另行设计。

## 7. 跨工具共享能力

这些能力应作为底座复用：

| 能力 | 用途 |
|---|---|
| workspace path resolve | 防止路径越界，供编辑器、版本控制、终端复用 |
| runtime token | 保护 browser API、terminal 和 Git API |
| file ignore policy | 默认隐藏点开头路径、`.git`、依赖和构建产物；Agent Dialog 设置开启后展示普通隐藏项和 `.agent-state/` |
| status / error model | 工具页统一 loading、empty、failed、disabled |
| changed files | 编辑器、版本控制、Agent Dialog 都需要展示变更 |
| provider capability | 集成管理和 Agent Dialog 需要知道当前 runtime 能力 |

## 8. 实施顺序建议

1. 工具总览页：先实现 `ToolHubTab`、工具 catalog 和顶部“新标签页”入口。
2. 版本控制：实现 Git 自动初始化、`.gitignore`、status、diff2html diff 展示、log。
3. 编辑器增强：接入文件预览优化 spec，完善代码高亮和文档预览。
4. 终端：实现 sandbox shell process 和 terminal tab。
5. 集成管理：实现项目级集成配置和脱敏展示。
6. 托管类工具：在开发工具闭环稳定后再拆部署、日志、数据分析、用量管理。

## 9. 验收

总览页验收：

1. 点击“新标签页”进入工具总览。
2. 页面展示 `开发工具`、`集成服务`、`托管` 三大类。
3. `预览`、`编辑器`、`终端`、`版本控制`、`集成管理` 都有明确卡片。
4. 已实现工具可以打开对应 tab。
5. 未实现工具展示清晰状态，不报错。

跨工具验收：

1. Agent Dialog 聊天不受工具页打开影响。
2. workspace 文件树不展示 `.git` 和 `.agent-state`。
3. fake runtime 和 OpenSandbox runtime 的工具入口一致。
4. 没有 runtime endpoint 或 token 失效时，工具页展示可理解错误。

## 10. 后续子 spec

优先拆分：

1. `workspace-version-control-design`：版本管理实现。
2. `workspace-terminal-design`：终端工具实现。
3. `workspace-integration-management-design`：集成管理实现。
4. `workspace-hosting-tools-design`：部署、日志、数据分析、用量管理。

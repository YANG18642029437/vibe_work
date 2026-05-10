# Architecture

## Module Role

`web` 是本地 AI 工作台前端。它连接 Java control-plane 取得项目/session/sandbox 元数据，再直连 sandbox 内的 `agent-dialog` 浏览器 API 完成对话、文件、transcript 和 approval 交互。

## Folder Tree

```text
src/
├── app.tsx                    # 路由根组件
├── main.tsx                   # React root
├── pages/                     # 项目管理页和项目工作台页
├── components/
│   ├── chat/                  # Agent Dialog 对话区
│   ├── files/                 # Workspace 文件面板
│   ├── layout/                # 项目侧栏等布局组件
│   ├── preview/               # Runtime preview 面板
│   ├── project/               # 项目卡片和创建弹窗
│   └── ui/                    # shadcn/ui 组件
├── hooks/                     # session 和 SSE 状态 hooks
└── lib/
    ├── api/                   # control-plane 与 agent-dialog client
    ├── agent-events/          # AgentEvent 类型、reducer、状态派生
    ├── browser-client-id.ts   # 浏览器 lease id
    └── utils.ts               # UI helper
```

## Key Components

| Component | Responsibility | Notes |
|---|---|---|
| `ProjectManagementPage` | 项目列表、搜索、状态筛选、新建项目弹窗 | 创建项目只保存元数据 |
| `ProjectWorkspacePage` | 三栏工作台布局，对话、文件、preview | desktop 用 resizable panels，mobile 用 tabs |
| `AgentDialogPanel` | 消息展示、composer、模型/权限覆盖、中断、approval 操作 | 通过 `agent-dialog-client` 发运行期请求 |
| `AgentMessageList` | 将 reducer 产出的 render items 渲染成用户消息、assistant Markdown、thinking、tool row | 使用 `react-markdown`、`remark-gfm`、`rehype-highlight` |
| `WorkspaceFilesPanel` | 展示 workspace 文件树和文件内容 | 使用 agent-dialog 文件 API |
| `RuntimePreviewPanel` | 展示 preview 状态和 iframe/open URL | 使用 control-plane preview descriptor |
| `useProjectWorkspaceSession` | 加载项目、创建/恢复 session、文件列表、preview | 组合 control-plane 与 agent-dialog query |
| `useAgentSessionStream` | transcript preload + SSE live stream | 处理 browser takeover 和 replay gap |
| `control-plane-client.ts` | control-plane fetch wrapper 和 DTO | 管理 `/projects` API |
| `agent-dialog-client.ts` | agent-dialog browser API client | 管理 messages、interrupt、approval、SSE、files、transcript、model/mode |
| `event-reducer.ts` | 将 `AgentEvent` 合并为 UI runtime state | 负责去重、连接态、process state、消息和 approval |

## Data Boundaries

- `control-plane-client.ts` 只访问 control-plane，例如 `GET /projects`、`POST /projects`、`POST /projects/{id}/session`、`GET /projects/{id}/preview`。
- `agent-dialog-client.ts` 只访问 `sessionView.sandbox.agentDialogPublicBaseUrl` 下的 runtime API。
- `useProjectWorkspaceSession` 负责进入工作台时创建或恢复 session，并在成功后加载文件和 preview。
- `useAgentSessionStream` 负责 transcript 和 SSE，不负责项目或 preview 查询。
- 组件层只发起用户动作，不直接维护协议细节。

## Runtime State

`SessionRuntimeState` 由 `event-reducer.ts` 维护：

- connection state: `connecting`、`connected`、`reconnecting`、`closed`
- process state: `idle`、`running`、`waiting_approval`、`interrupting`、`failed`、`terminated`
- conversation messages
- reasoning blocks
- tool activity
- pending approvals
- changed files
- context usage
- runtime model and permission mode
- takeover and error messages

## Constraints

- `browserClientId` 由 `getBrowserClientId()` 生成并参与 session/browser lease。
- `VITE_AGENT_WORKSPACE_ROOT` 只用于本地 provider 调试时覆盖 workspace root。
- API client 已支持 access token 注入，SSE 使用 query 参数，fetch 使用 authorization header；当前 control-plane 默认返回 `runtimeAccess.authMode=none`。
- permission mode 真实状态以 `mode-change` / `status` 合并结果为准，UI 不直接信任本地临时值。
- `browser.takeover` 会关闭当前 SSE，并禁用 composer。
- transcript preload 失败不阻塞 SSE 实时连接。
- shadcn/ui 组件保持通用，不写业务协议。
- 修改消息渲染时优先看 `message-list.tsx` 和 `event-reducer.ts`，不要把 Markdown、thinking、tool row 逻辑重新塞回 `AgentDialogPanel`。

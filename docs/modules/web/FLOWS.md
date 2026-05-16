# Core Flows

## 新建项目

### Goal

在项目管理首页创建项目元数据，不立即启动 sandbox。

### Trigger

用户在 `ProjectCreateDialog` 提交项目名称、描述和 provider。

### Steps

1. `ProjectManagementPage` 用 `useMutation` 调用 `createProject`。
2. `control-plane-client.ts` 发送 `POST /projects`。
3. control-plane 返回 `ProjectCardView`，通常 `sandboxStatus=not_started`。
4. mutation 成功后 invalidate `["projects"]`，关闭弹窗并展示 toast。
5. `ProjectCardGrid` 渲染最新项目列表。

### Key Files

- `apps/web/src/pages/project-management-page.tsx`
- `apps/web/src/components/project/project-create-dialog.tsx`
- `apps/web/src/components/project/project-card-grid.tsx`
- `apps/web/src/lib/api/control-plane-client.ts`

## 打开项目工作台

### Goal

进入工作台时让 control-plane 创建或恢复唯一 sandbox/session，并返回 Web 直连 agent-dialog 所需的 endpoint。

### Trigger

用户打开 `/projects/:projectId`。

### Steps

1. `ProjectWorkspacePage` 从 route params 获取 `projectId`。
2. `useProjectWorkspaceSession` 调用 `getProject(projectId)`。
3. hook 读取 `browserClientId`。
4. hook 调用 `createProjectSession(projectId, { browserClientId, workspacePath })`。
5. control-plane 返回 `ProjectSessionView`，包含 project、session、sandbox、runtime defaults、capabilities、runtime access、browser lease。
6. session 成功后 hook 启用 `listWorkspaceFiles` 和 `getProjectPreview` 查询。
7. 页面把 session view 传给对话、文件和 preview 三个面板。

### Key Files

- `apps/web/src/pages/project-workspace-page.tsx`
- `apps/web/src/hooks/use-project-workspace-session.ts`
- `apps/web/src/lib/browser-client-id.ts`
- `apps/web/src/lib/api/control-plane-client.ts`

## Transcript preload 和 SSE live stream

### Goal

让工作台刷新或重连后先恢复 transcript，再接收 live event。

### Trigger

`useAgentSessionStream(sessionView)` 收到有效 `agentDialogSessionId` 和 `browserClientId`。

### Steps

1. hook reset reducer 到初始 runtime state。
2. `syncTranscript()` 调用 `loadAgentTranscript`，从 `afterSeq` 游标开始读取历史事件。
3. 每个 transcript event 进入 `reduceAgentEvent`。
4. transcript preload 失败时吞掉错误，不阻塞实时 SSE。
5. `createAgentEventSource` 连接 `GET /v1/sessions/{sessionId}/events/stream`。
6. hook 为所有 `AGENT_EVENT_TYPES` 注册 listener。
7. event session id 不匹配时忽略。
8. `browser.takeover` 会关闭当前 EventSource。
9. `replay_gap` 会触发按最新 seq 再次拉 transcript。

### Key Files

- `apps/web/src/hooks/use-agent-session-stream.ts`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-types.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`

## 发送消息和中断 turn

### Goal

用户在对话区发送输入，运行中可中断当前 turn。

### Trigger

- Enter 提交 composer。
- 运行中点击停止按钮。

### Steps

1. `AgentDialogPanel` 从 session view 和 runtime state 计算 composer 可用状态。
2. 发送时调用 `sendAgentMessage`。
3. request body 包含 `input.text`、空 attachments、model/permission/thinking overrides、browser client id。
4. agent-dialog 返回 `accepted`、`runId`、`queuedPosition` 和 effective config。
5. 后续 UI 状态由 SSE event reducer 更新。
6. `AgentMessageList` 根据 reducer 产出的 render items 渲染 Markdown、thinking、tool call 和 unknown event。
7. 中断时调用 `interruptAgentRun`。
8. 如果 agent-dialog 返回 `interrupted=false`，展示当前没有可中断任务的 toast。

### Key Files

- `apps/web/src/components/chat/agent-dialog-panel.tsx`
- `apps/web/src/components/chat/message-list.tsx`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`

## 切换 permission mode

### Goal

用户在对话区切换 permission mode，并让后续 provider turn 使用新的模式。

### Trigger

用户在 `AgentDialogPanel` 的 permission mode 下拉框选择新值。

### Steps

1. `AgentDialogPanel` 先更新本地 override，保证 UI 立即反映选择。
2. 如果 session 已存在，调用 `setAgentPermissionMode`。
3. `agent-dialog-client.ts` 发送 `PUT /v1/sessions/{sessionId}/mode`。
4. agent-dialog 返回当前 mode 和 `modeVersion` 后，组件同步本地 override 并展示 toast。
5. 如果请求失败，展示错误 toast；后续真实状态仍以 SSE/status event 和 reducer 为准。
6. reducer 监听 `mode-change`，按 `modeVersion` 只接受更新版本，避免旧事件覆盖新值。

### Key Files

- `apps/web/src/components/chat/agent-dialog-panel.tsx`
- `apps/web/src/components/chat/mode-selector.tsx`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`

## 切换默认模型

### Goal

用户在对话区切换模型，并直接写入 agent-dialog runtime defaults。

### Trigger

用户点击 composer 底部工具栏的模型按钮，并在弹出列表中选择新值。

### Steps

1. `event-reducer.ts` 从 connected snapshot 和 status event 合并 `availableModelOptions`，并保留 `availableModels` 作为兼容字段。
2. `model-options.ts` 按结构化选项、字符串选项、provider 默认值的优先级归一化为 `ModelOptionView[]`。
3. `AgentDialogPanel` 用 `ModelSelectorButton` 在 composer 底部展示当前模型 label；列表中不提供“自动”选项。
4. 用户选择新模型后，组件先更新本地 model override，保证 UI 立即反馈。
5. 调用 `setAgentModel`，请求 `PUT /v1/sessions/{sessionId}/model`。
6. 请求成功后保留新模型，并提示“下一条消息生效”；失败则 toast 报错并回退到上一个值。
7. 后续真实值以 `status.model` 和 `status.availableModelOptions` 为准。

### Key Files

- `apps/web/src/components/chat/agent-dialog-panel.tsx`
- `apps/web/src/components/chat/model-selector-button.tsx`
- `apps/web/src/components/chat/model-options.ts`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`
- `apps/agent-dialog/src/routes/session-routes.ts`
- `apps/agent-dialog/src/sessions/dialog-process.ts`

## Approval 操作

### Goal

当 runtime state 中存在 pending approvals 时，用户可以 approve 或 deny。

### Trigger

用户在 `AgentDialogPanel` 点击 approval 按钮。

### Steps

1. `event-reducer.ts` 在收到 `approval.requested` 时追加 `pendingApprovals`，并将 process state 设为 `waiting_approval`。
2. `AgentDialogPanel` 渲染待处理 approval。
3. 用户点击批准、拒绝，或“批准并改为自动编辑”后调用 `resolveApproval`。
4. request body 包含 `decision`、可选 `comment` 和 browser client id。
5. agent-dialog 返回 accepted 后，后续 `approval.resolved` event 由 reducer 移除 pending approval。
6. 如果决策是 `approve_accept_edits`，后续 `mode-change` 会把 UI 同步到 `acceptEdits`。

### Key Files

- `apps/web/src/components/chat/agent-dialog-panel.tsx`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`

## Workspace 文件面板

### Goal

展示 sandbox workspace 文件树，并读取单个文件内容。

### Trigger

session 创建成功后自动加载，或用户刷新文件面板。

### Steps

1. `useProjectWorkspaceSession` 在 session query 成功后调用 `listWorkspaceFiles`。
2. `agent-dialog-client.ts` 请求 `/workspace/files`。
3. `WorkspaceFilesPanel` 展示 entries、变更文件提示和加载状态。
4. 需要读取文件内容时调用 `readWorkspaceFile`。
5. runtime state 中的 `changedFiles` 可作为文件变更视觉提示。
6. `useProjectWorkspaceSession` 同时读取 `/workspace/changes`。
7. SSE `file_changed` 与 API changes 按 path 合并。
8. `ChangedFilesList` 展示最近变更并复用文件读取 API 打开文件。

### Key Files

- `apps/web/src/hooks/use-project-workspace-session.ts`
- `apps/web/src/components/files/workspace-files-panel.tsx`
- `apps/web/src/components/files/changed-files-list.tsx`
- `apps/web/src/lib/api/agent-dialog-client.ts`
- `apps/web/src/lib/agent-events/event-reducer.ts`

## Runtime preview 面板

### Goal

展示 control-plane 查询到的 preview 状态、端口和 URL。

### Trigger

session 创建成功后自动加载，或用户刷新 preview 面板。

### Steps

1. `useProjectWorkspaceSession` 在 session query 成功后调用 `getProjectPreview(projectId)`。
2. `control-plane-client.ts` 请求 `GET /projects/{projectId}/preview`。
3. `RuntimePreviewPanel` 根据 `status` 展示 `not_configured`、`starting`、`ready` 或 `failed`。
4. ready 且有 URL 时展示 iframe/open 操作。
5. preview 不负责启动用户应用，只展示 control-plane 返回的 descriptor。

### Key Files

- `apps/web/src/hooks/use-project-workspace-session.ts`
- `apps/web/src/components/preview/runtime-preview-panel.tsx`
- `apps/web/src/lib/api/control-plane-client.ts`

## 附件上传和发送

### Goal

让用户在工作台输入框中选择文件，上传到当前 agent-dialog session，并随下一条消息发送附件引用。

### Trigger

用户点击 composer 附件按钮并选择文件。

### Steps

1. Web 根据 provider catalog 的 `capabilities.attachments` 展示附件按钮。
2. 用户选择文件后，Web 立即调用 `uploadSessionFiles()`。
3. 上传成功后 composer 展示附件 chip。
4. 发送消息时，Web 把 chip 对应的 `UploadedFile[]` 作为 `input.attachments` 发送。
5. 消息发送成功后清空当前 composer 附件列表。

### Key Files

- `apps/web/src/components/chat/agent-dialog-panel.tsx`
- `apps/web/src/components/chat/attachment-chip-list.tsx`
- `apps/web/src/lib/api/agent-dialog-client.ts`

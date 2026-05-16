# Web React + shadcn/ui 具体实现设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 背景

`apps/web` 是面向用户的 Coze Code 风格工作台，负责项目创建、项目级唯一 session、对话、工具调用、文件和运行状态展示。它不直接调用 OpenSandbox，也不接触 provider key；项目生命周期 API 经由 `apps/control-plane`，运行期消息、控制命令和 SSE 直连 sandbox 暴露的 `agent-dialog` 浏览器 API。内部 MVP 阶段暂不设计浏览器 token。

项目创建时必须选择 `codex` 或 `claude`。provider 是项目固定属性，第一版创建后不允许修改；Web 只能展示项目 provider，不能在启动 session 时临时覆盖。

用户明确要求：

1. 使用 React 创建 Web 项目。
2. 使用 shadcn/ui 作为 UI 基础。
3. 使用 shadcn skill 形成规范约束。

本文档只做 `apps/web` 的具体实现设计，不开始生成代码。

## 设计结论

第一版采用：

```text
apps/web
  -> React + Vite + TypeScript
  -> shadcn/ui
  -> Tailwind CSS
  -> React Router
  -> TanStack Query
  -> EventSource SSE
  -> control-plane lifecycle API
  -> agent-dialog runtime API/SSE
```

### yepanywhere 母版迁移策略（2026-05-08 补充）

Web 端实现同样采用“yepanywhere 母版迁移 + 非目标裁剪”：

1. 会话页行为优先对齐 yepanywhere `SessionPage` 主链路：发送、队列、重连、状态展示。  
2. 输入区优先对齐 `MessageInput` 的交互语义：回车发送、队列发送、工具入口、模型与权限模式控制。  
3. 事件消费优先对齐“connected/replay/live 合并”思路，避免只做一次性请求后静态渲染。

Web 端裁剪边界：

- 不实现 yepanywhere remote 模式、relay、E2E 加密连接。
- 不实现 push notification 与移动端系统级交互。
- 不实现非项目管理模块（集成管理、资源库、任务中心等）。
- 右侧运行预览继续保留占位，不提前接入复杂端口发现和代理。

理由：

- Vite + React 足够轻，适合当前本地 MVP。
- shadcn/ui 是源码型组件体系，方便和项目长期设计系统合并。
- 工作台是应用界面，不做营销首页，首屏直接进入可操作工作台。
- 不引入 Next.js 服务端能力，避免第一版在 Java 后台之外再引入一个 Web server 复杂度。
- 第一版 Web 以 project 为唯一工作区单位；一个 project 只显示一个运行 session 和一个 sandbox 状态，不提供 session 列表或 session 切换。

## shadcn Skill 规范约束

实现阶段必须遵守 shadcn skill 的以下规则。

### CLI 规则

- 初始化和新增组件必须使用项目 package runner 调用 shadcn CLI：

```bash
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button card sidebar tabs table badge dialog sheet drawer alert sonner skeleton spinner tooltip separator scroll-area resizable input textarea select checkbox switch toggle-group field
```

- 如果后续选择 preset，不能手动解析 preset code，必须直接传给 shadcn CLI。
- 组件使用前必须先确认已安装；新增或更新组件时先看 `pnpm dlx shadcn@latest info` 和必要的 `pnpm dlx shadcn@latest docs <component>`。
- 第三方 registry 组件不得默认引入；如需 registry block，必须先明确 registry 来源。

### 组件优先规则

- 使用 shadcn 组件组合，不手写类似组件：
  - 操作按钮用 `Button`。
  - 表单用 `FieldGroup`、`Field`、`FieldLabel`、`Input`、`Textarea`、`Select`。
  - 状态用 `Badge`。
  - 空态用 `Empty`。
  - 提示用 `Alert`。
  - loading 用 `Skeleton` / `Spinner`。
  - 侧栏用 `Sidebar`。
  - 对话详情区用 `ScrollArea`。
  - 右侧文件/预览/日志可用 `Tabs`。
  - 可调整区域用 `Resizable`。
  - 弹窗用 `Dialog` / `Sheet` / `Drawer`，并必须包含 Title。
  - toast 使用 `sonner`。

### 样式规则

- Tailwind 使用语义 token：`bg-background`、`text-foreground`、`text-muted-foreground`、`border-border`、`bg-muted`、`bg-primary`。
- 禁止使用 raw color 表达状态，例如 `bg-blue-500`、`text-emerald-600`。
- `className` 只负责布局和间距，不覆盖 shadcn 组件自身颜色和 typography。
- 布局间距用 `gap-*`，禁止 `space-x-*` / `space-y-*`。
- 宽高相等用 `size-*`，例如图标按钮容器用 `size-8`。
- 文本截断用 `truncate`。
- 条件 class 使用 `cn()`。
- overlay 组件不手写 `z-index`。

### 图标规则

- 图标库使用 shadcn 项目初始化后的 `iconLibrary`，第一版推荐 lucide。
- Button 内图标必须设置 `data-icon="inline-start"` 或 `data-icon="inline-end"`。
- Button 内图标不写 `size-4`、`w-4 h-4` 等尺寸 class。

### 表单规则

- 表单布局必须使用 `FieldGroup` + `Field`，不使用裸 `div` 堆表单项。
- 2 到 7 个选项使用 `ToggleGroup`，例如创建项目时的 provider 选择。
- 校验错误使用 `data-invalid` + `aria-invalid`。
- 二元选项使用 `Switch` 或 `Checkbox`。

## 目录结构

```text
apps/web/
  package.json
  vite.config.ts
  tsconfig.json
  components.json
  index.html
  src/
    main.tsx
    app.tsx
    routes/
      app-routes.tsx
    pages/
      workspace-page.tsx
      project-create-page.tsx
    components/
      layout/
        app-shell.tsx
        project-sidebar.tsx
        workspace-header.tsx
        right-inspector.tsx
      project/
        project-create-dialog.tsx
        project-list.tsx
      chat/
        conversation-view.tsx
        message-composer.tsx
        turn-card.tsx
        reasoning-block.tsx
        tool-call-row.tsx
        approval-panel.tsx
        deferred-queue-list.tsx
      files/
        file-tree.tsx
        file-viewer.tsx
      preview/
        preview-panel.tsx
      status/
        connection-status.tsx
        sandbox-status-badge.tsx
      ui/
        shadcn generated components
    lib/
      api/
        control-plane-client.ts
        event-stream-client.ts
        query-keys.ts
      agent-events/
        event-types.ts
        event-reducer.ts
        transcript-merge.ts
      utils.ts
    hooks/
      use-agent-session-stream.ts
      use-active-project-session.ts
      use-projects.ts
      use-session-actions.ts
    styles/
      globals.css
```

## 页面与布局

### 视觉参考

第一版 Web 实现以项目内设计图为视觉参考：

```text
docs/assets/web/2026-05-07-web-project-management-home-reference.png
docs/assets/web/2026-05-07-web-project-workspace-reference.png
```

![Web 项目管理首页参考图](../../assets/web/2026-05-07-web-project-management-home-reference.png)

![Web 项目工作台参考图](../../assets/web/2026-05-07-web-project-workspace-reference.png)

该图确定两类核心页面：

- 项目管理首页：只做项目管理，不展示集成管理、资源库、任务中心、API & SDK、文档等后续模块。
- 项目工作台：进入项目后展示 agent-dialog 对话、sandbox workspace 文件和预览占位三栏；真实预览能力后续再做。

### 项目管理首页

首屏展示项目管理，不做 landing page，也不自动进入某个项目工作台。

布局：

```text
ProjectManagementPage
  top: page title + search + 新增项目
  filters: 项目状态 / 运行状态
  content: ProjectGrid
```

设计要求：

- 左侧只保留产品标识、`项目管理` 当前导航和 `新建项目` 主按钮。
- 第一版不展示集成管理、资源库、任务中心、API & SDK、文档等导航项；这些能力进入后续阶段。
- 主区域展示项目搜索、项目筛选和项目卡片列表。
- 项目卡片展示项目名称、描述、provider、sandbox 状态、最近更新时间和“打开项目”入口。
- 项目可以显示 `未启动` 状态，表示只存在项目元数据，尚未创建 session/sandbox。
- 项目卡片数据来自 `GET /projects` 的项目列表 DTO，包含 `provider`、`runnerMode`、`sandboxStatus`、`lastError` 和 `lastEditedAt`，避免前端逐个请求 session。
- 移动端项目列表使用单列卡片，筛选区折叠到 `Sheet` 或顶部紧凑区域。

### 项目工作台

进入项目工作台时，Web 必须先调用 `POST /projects/{projectId}/session`，等待 session/sandbox 创建或恢复成功后再连接 SSE。项目创建成功本身仍不创建 session/sandbox。

进入项目后的页面采用三栏布局：

```text
ProjectWorkspacePage
  header: 返回 + 项目名称 + sandbox 状态 + provider + 部署入口
  left: AgentDialogPanel
  center: WorkspaceFilesPanel
  right: RuntimePreviewPlaceholder
```

设计要求：

- 左栏是 `agent-dialog` 对话展示，包含 turn-based 消息、工具调用、approval、状态卡片和 composer。
- 左栏第一版要演进为轻量 Agent 控制台，参考 yepanywhere 的实时监督体验，但只保留本项目 MVP 需要的控制面：等待提示、错误可见、用户确认、上下文空间、模型选择和技能选择。
- 中栏是 sandbox 工作空间文件，包含文件树、文件工具栏和文件查看区域。
- 右栏第一版只展示预览占位和待办说明，不调用预览 API；真实运行预览、URL bar、端口发现和控制台后续单独设计。
- 布局使用 `Resizable` 支持三栏宽度调整。
- 当 session/sandbox 创建中时，工作台显示全局连接中状态；创建失败时保留项目页并展示失败原因与“重试连接”。
- 移动端优先展示对话栏，文件和预览占位通过 `Tabs` 或 `Sheet` 切换。

### Agent Dialog 控制台增强

`AgentDialogPanel` 不再只是一个 chat composer，而是当前项目 agent 会话的控制台。第一版参考 yepanywhere 的“server-owned process + event stream + approval/replay”体验，但不引入移动端远程控制、push、复杂权限策略和技能市场。

控制台布局：

```text
AgentDialogPanel
  header: 连接状态 + processState + provider/runnerMode
  stream: messages + waiting indicator + tool cards + approval cards + error cards
  composer: textarea + bottom toolbar(permission mode + attachments + model select + "/" tools + context usage + send)
```

顶部状态区：

- `connectionState` 显示 `connecting`、`connected`、`running`、`waiting_approval`、`failed`、`reconnecting`、`closed`，避免所有异常都被展示成“重连中”。
- `processState=in_turn` 且尚未收到 assistant 输出时，消息流里展示“Agent 正在思考/执行”的等待提示。
- `processState=failed` 时展示 `error` 事件的真实错误原因，例如 provider binary 缺失、workspace 不存在、认证失败或 SDK 启动失败。
- `complete` 到达后，等待提示收起，composer 恢复可输入。

上下文空间：

- 上下文窗口占用放在 composer 底部工具栏右侧，参考 yepanywhere 输入框下方的紧凑百分比指示器，不放在控制台顶部。
- 第一版字段来自 `status` 或 `complete` payload，结构为：

```ts
interface ContextUsageView {
  usedTokens?: number;
  totalTokens?: number;
  remainingTokens?: number;
  remainingPercent?: number;
  source: "provider" | "estimated" | "unknown";
}
```

- 如果 provider 尚未返回 token usage，则显示“等待模型返回上下文信息”，不能伪造具体 token。
- Codex `usage.input_tokens/output_tokens/cached_input_tokens/reasoning_output_tokens` 和 Claude SDK `usage` 后续由 agent-dialog normalizer 收敛为统一 `context` payload。

模型选择：

- 模型选择放在 composer 底部工具栏里，和权限模式、附件、`/` 工具入口并列。
- 项目 provider 创建后不可修改，但当前会话或单次消息可以选择 model。
- `codex` 项目只展示 Codex 模型候选；`claude` 项目只展示 Claude 模型候选。
- 第一版模型列表可以使用前端静态候选：
  - Codex：`default`、`gpt-5.5`、`gpt-5.4`、`gpt-5.4-mini`
  - Claude：`default`、`sonnet`、`opus`
- 如果 agent-dialog 后续提供 `/models` 或 `status.availableModels`，以前端静态候选为 fallback。
- 发送消息时把 `model` 作为 message metadata 传给 agent-dialog；provider 不支持时由 agent-dialog 返回 `status` 或 `error` 明确降级。

技能选择：

- 技能选择是当前消息的执行上下文，不改变项目 provider。
- 第一版入口放在 composer 底部 `/` 工具按钮内；后续如果技能较多，再升级为 Command/Popover 面板。
- 第一版使用前端静态技能候选，参考当前工作流：
  - `frontend`
  - `debugging`
  - `code-review`
  - `docs`
  - `test`
- UI 使用 `ToggleGroup` 或紧凑多选控件，展示为可扫描的技能标签。
- 发送消息时把 `skills` 数组作为 message metadata 传给 agent-dialog；agent-dialog 第一版可将其转成 prompt context，后续再映射到 Codex/Claude 原生 skills。

用户确认：

- `approval_requested` 在消息流中展示确认卡片，包含工具名称、目标文件/命令、风险摘要和“允许 / 拒绝”按钮。
- 如果后端 approval API 尚未完成，按钮必须明确显示“确认接口待接入”，不能假装已批准。
- `approval_resolved` 到达后，卡片状态更新为已允许或已拒绝。
- `waiting_approval` 时 composer 可以输入后续消息，但需要提示这些消息会进入 deferred queue。

事件卡片：

- `tool_started/tool_output` 展示为工具事件卡片。
- `file_changed` 展示为文件变更条目，透明度不足时显示 `opaque` 摘要。
- `deferred_queue_changed` 展示排队消息数量。
- `replay_gap` 展示“历史事件缺口”，提示 transcript 恢复能力后续接入。

本地 Web 联调约束：

- sandbox 内正式 workspace 仍是 `/workspace/projects/<projectId>`。
- 当 Web 临时连接宿主机本地 `agent-dialog` 时，可以通过 `VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects` 覆盖进入项目时传给 control-plane 的 `workspacePath`。
- 该覆盖只用于本地 provider 调试，不改变 OpenSandbox 容器内路径约定。

### 对标 yepanywhere 功能实现方式（图1/图2）

以下能力参考 yepanywhere 当前实现，按“可直接复用的交互模式 + 本项目 MVP 落地约束”整理。目标是让 `apps/web` 左侧 Agent 区域从“能发消息”升级为“可监督、可中断、可恢复”的工程控制台。

参考源码（yepanywhere）：

- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/NewSessionForm.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/MessageInput.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/MessageInputToolbar.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/ModeSelector.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/ThinkingIndicator.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/renderers/blocks/ThinkingRenderer.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/ToolApprovalPanel.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/ModelSwitchModal.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/SlashCommandButton.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/components/ContextUsageIndicator.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/client/src/pages/SessionPage.tsx`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/server/src/routes/processes.ts`
- `/Users/yangyongxiang/Desktop/code/github/yepanywhere/packages/server/src/routes/sessions.ts`

#### yepanywhere composer 工具栏按钮对照

yepanywhere 的 composer 是 `Textarea` 在上、工具栏在下。工具栏左侧是会影响“下一条消息或当前 process 行为”的输入辅助，右侧是上下文状态和发送/中断动作。按钮语义如下：

| 位置/按钮 | yepanywhere 功能 | 关键源码 | 运行时连接点 | 本项目落地规则 |
|---|---|---|---|---|
| `Edit automatically` 权限模式 | 切换工具权限策略。可选 `Ask before edits`、`Edit automatically`、`Plan mode`、`Bypass permissions`，并支持 `Hold` 软暂停 | `ModeSelector.tsx`、`MessageInputToolbar.tsx` | `MessageInput` 将 `mode` 传入 `queueMessage/resumeSession`；独立切换时可调用 `PUT /sessions/:sessionId/mode` | 底部工具栏保留权限模式选择；第一版发送消息时带 `permissionMode`，后续补独立 mode API |
| 回形针 | 附件上传，支持文件选择和粘贴上传。上传与发送解耦，发送前等待 in-flight upload 完成 | `MessageInput.tsx`、`SessionPage.tsx handleAttach` | `connection.upload(projectId, sessionId, file)`，最终进入 message `attachments` | 第一版先做按钮占位；正式接入时按“先上传、再随消息发送”实现，不能把本地 File 直接塞进 message |
| 时钟图标 | Thinking 开关，不是历史按钮。循环 `off -> auto -> on`；`auto` 状态图标带 `A` 标记 | `MessageInputToolbar.tsx`、`useModelSettings.ts` | `getThinkingSetting()` 进入 `resumeSession/queueMessage`；provider 支持时可动态调整 thinking tokens | 按 yepanywhere 语义实现为 thinking toggle；不要命名为历史记录 |
| 麦克风 | 语音输入。使用 Web Speech API，将 final transcript 追加到输入框，interim transcript 临时展示 | `VoiceInputButton.tsx`、`useSpeechRecognition` | 前端能力，无后端必需；受浏览器支持和 server capability 影响 | 可后置；第一版按钮不展示，避免误以为已支持语音 |
| `/` | Slash commands。展示 provider/process 支持的命令；选择后插入 `/<command>`；前端可拦截本地命令 | `SlashCommandButton.tsx`、`SessionPage.tsx handleCustomCommand` | `GET /processes/:processId/commands` 获取命令；`/model` 被前端拦截打开模型弹窗 | 底部工具栏保留 `/`；模型切换应优先通过 `/model` 弹窗触发，不做顶部常驻模型卡片 |
| `/model` | 模型切换入口，不是独立常驻按钮。打开模型切换弹窗 | `ModelSwitchModal.tsx`、`SessionPage.tsx handleCustomCommand` | `GET /processes/:processId/models`、`POST /processes/:processId/model` | agent-dialog 后续补 `/models` 与 `/model` runtime API；第一版可静态列表占位 |
| 百分比上下文 | 当前 context usage 指示。显示用量百分比，75%/90% 分级预警 | `ContextUsageIndicator.tsx` | session detail / metadata 返回 `contextUsage`，也可来自 runtime `status/complete` payload | 放在 composer 工具栏右侧；未拿到 usage 时显示 unknown/等待，不伪造 token |
| 三横线 queue | 运行中且输入有内容时出现，把消息加入 deferred queue，当前 turn 结束后自动发送 | `MessageInputToolbar.tsx`、`MessageInput.tsx handleQueue` | `POST /sessions/:sessionId/messages`，body 带 `deferred=true`；可 `DELETE /sessions/:sessionId/deferred/:tempId` 取消 | 运行中发送行为应转为 queue，不直接并发写入 provider stdin |
| 绿色上箭头 | 发送消息。空内容禁用；桌面 Enter 也可发送 | `MessageInput.tsx handleSubmit` | `resumeSession` 或 `queueMessage`，带 `mode`、`thinking`、`attachments`、`tempId` | 第一版继续用 `POST /messages`；下一步补 `model/permissionMode/skills/thinking` metadata |
| 红色方块 stop | 中断当前 turn。优先 graceful interrupt，失败再 abort process | `MessageInputToolbar.tsx`、`SessionPage.tsx handleAbort` | `POST /processes/:processId/interrupt`，fallback `POST /processes/:processId/abort` | agent-dialog 要区分 `interrupt` 和 `abort`；UI 显示 `interrupting`，不能只显示“重连中” |
| 待审批提示 | approval panel 折叠后，工具栏显示待处理 approval/question 指示，点击可展开 | `ToolApprovalPanel.tsx`、`MessageInputToolbar.tsx pendingApproval` | `POST /sessions/:sessionId/input` 提交 approve/deny/feedback | 第一版 approval 卡片可以占位，但按钮必须标注未接入，避免假成功 |

注意事项：

- 模型选择不是截图里常驻顶部控件；yepanywhere 通过 `/model` 唤起模型切换弹窗。
- 时钟图标是 thinking toggle，不是历史记录。
- 权限模式、thinking、model、attachments 都是“发送消息上下文”的一部分，应随下一条消息或 process runtime API 生效。
- 上下文百分比是状态指示器，不是可点击配置入口。

1. 权限模式与模型选择

- 权限模式采用独立控件（移动端 bottom sheet + 桌面端 dropdown），模式包含 `default`、`acceptEdits`、`plan`、`bypassPermissions`，并带 `hold`（软暂停）开关。
- 模型切换分两层：
  - 新会话前选择 provider/model 默认值。
  - 会话进行中通过 modal 切换模型（调用 process 级 API）。
- 本项目落地：
  - 保留项目级 provider 不可改。
  - `permissionMode` 放在 composer 底部工具栏，`model` 优先通过 `/model` 打开模型切换弹窗。
  - Web 消息发送时带 `model`/`permissionMode` metadata；agent-dialog 返回不支持时必须显式提示，不静默降级。

2. 思考过程展示（Thinking / Ruminating）

- yepanywhere 分为两类展示：
  - 紧凑状态指示器：`ThinkingIndicator`（dot/pill）。
  - 内容块渲染：`thinking` block 默认折叠、可展开查看完整 reasoning 文本。
- 本项目落地：
  - `processState=in_turn` 且 assistant 未产出正文时展示“思考中”占位。
  - 接到 `reasoning` 或 `thinking` 类事件时渲染可折叠块，默认折叠。
  - 推理文本和最终回答分区显示，避免混在同一气泡中。

3. 中断与停止

- yepanywhere 先调用 `interrupt`（优雅中断），失败再 fallback `abort`（强制终止进程）。
- 工具栏在“运行中且当前无可发送内容”时显示红色 stop 按钮。
- 本项目落地：
  - `POST /interrupt` 作为首选。
  - `interrupt` 不支持或失败时 fallback `abort`。
  - UI 状态区要区分 `interrupting` 和 `failed`，不能统一成“重连中”。

4. 输入体验：回车发送、排队消息、历史草稿

- yepanywhere 的键盘行为：
  - 桌面端：Enter 发送；`Shift/Ctrl+Enter` 换行（可配置）。
  - 移动端：Enter 换行，使用发送按钮提交。
  - 运行中支持 `Ctrl+Enter` 进入 deferred queue。
- 本项目落地：
  - 复用上述 Enter 策略。
  - 运行中发送行为改为 Queue（不丢消息）。
  - 输入草稿按 `projectId/sessionId` 持久化，发送成功清草稿，失败自动恢复。

5. 附件上传

- yepanywhere 采用“上传与发送解耦”：
  - 文件先异步上传，显示逐文件进度。
  - 点击发送时如果仍有上传中任务，先等待上传完成再一起发消息。
  - 上传失败的文件不进入最终 message attachments。
- 本项目落地：
  - composer 支持点击上传与粘贴上传。
  - `attachments` 与 `uploadProgress` 分开管理。
  - 发送前等待 in-flight 上传 promise 全部 settle，再组装 message payload。

6. 历史消息与分页恢复

- yepanywhere session detail API 支持增量与反向分页：
  - `afterMessageId`：向前增量拉新消息。
  - `beforeMessageId + tailCompactions`：回拉旧消息块。
  - 返回 `pagination.hasOlderMessages` 驱动“加载更早消息”。
- 本项目落地：
  - 第一版至少支持 transcript 全量读取 + SSE replay。
  - 第二版补充 `before/after` 游标分页，避免长会话首屏过重。
  - `replay_gap` 出现时给出“恢复历史”提示，不伪装为网络抖动。

7. `/` 唤出工具与技能命令

- yepanywhere 通过 `SlashCommandButton` 展示命令菜单，命令来源于 process 动态能力接口（`GET /processes/:processId/commands`）。
- 输入框支持插入 `/<command>`，并允许拦截本地命令（例如 `/model` 打开模型切换）。
- 本项目落地：
  - 左侧 composer 增加 `/` 按钮和命令面板。
  - 命令源优先用 agent-dialog 返回的 `availableCommands`，静态命令作为 fallback。
  - 支持本地命令分发：`/model`、`/skill`、`/help`。

8. 审批与用户确认

- yepanywhere `ToolApprovalPanel` 包含：
  - 明确的问题文案（是否允许某工具执行）。
  - 快捷键 `1/2/3` 决策。
  - 可选“拒绝并给反馈”输入框。
  - 折叠态下在工具栏显示“待处理 approval”指示器。
- 本项目落地：
  - 保留折叠/展开、待处理指示、快捷批准/拒绝。
  - approval 未接后端时按钮明确标注“待接入”，避免假成功。
  - `waiting_approval` 下仍允许用户输入，但提示会进入 deferred queue。

9. 上下文空间可视化

- yepanywhere 用 `ContextUsageIndicator` 显示 context 百分比饼图，并按阈值（75%/90%）变色预警。
- 数据来自最近一次 assistant usage，服务端会在 session API 返回 `contextUsage`。
- 本项目落地：
  - 顶部展示 `used/total/remaining/percent`。
  - 未拿到 usage 时展示 `unknown` 占位，不显示伪造 token。
  - 预警阈值沿用 75%/90%，并在达到 90% 时给出压缩建议提示。

### 项目创建

入口：

- 项目管理首页左侧或顶部的 `新建项目` 按钮。
- 空项目列表时的 `Empty` action。

表单字段：

- project name
- description
- provider：`codex` / `claude`

组件约束：

- 使用 `Dialog` 或 `Sheet`。
- 表单使用 `FieldGroup`。
- provider 使用 `ToggleGroup` 或 `Select`，创建成功后不可编辑。
- 创建中按钮使用 `Spinner` + `disabled`。
- 创建成功后可以进入项目工作台；进入项目工作台时才创建或恢复该项目唯一 session/sandbox。
- 创建项目本身不自动创建 session，不自动创建 sandbox，也不连接 SSE。

### 进入项目工作台

入口：

- 用户点击项目卡片的“打开项目”。
- 用户直接访问 `/projects/:projectId`。

行为：

- Web 每个 tab 使用 `sessionStorage` 生成 `browserClientId`。
- Web 进入项目工作台时调用 Java control-plane 的 `POST /projects/{projectId}/session`，请求带上 `browserClientId`。
- Web 不直接调用 `agent-dialog POST /v1/sessions`。
- Web 不传 provider 或 runnerMode；control-plane 从项目元数据读取固定 provider 并派生 runnerMode。
- control-plane 返回 `ProjectSessionView` 后，Web 再连接 `agent-dialog` SSE。
- SSE 连接成功后，用户才能发送消息到 `agent-dialog /messages`。
- 如果新 sandbox 或 session 创建失败，Web 停留在项目工作台并用弹窗或 toast 展示 control-plane 返回的失败原因，提供“重试连接”。
- 同一项目只允许一个浏览器工作台访问；新浏览器进入并接管后，旧浏览器收到 `browser_takeover` 事件并中断连接。

## 数据流

### API Client

`control-plane-client.ts` 封装项目生命周期 API：

```text
POST /projects
GET  /projects
GET  /projects/{projectId}
POST /projects/{projectId}/session
GET  /projects/{projectId}/session
GET  /projects/{projectId}/files
GET  /projects/{projectId}/files/read
```

`agent-dialog-client.ts` 封装 sandbox runtime API：

```text
POST {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/messages
POST {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/interrupt
POST {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/approvals/{approvalId}
GET  {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/transcript
```

规则：

- Web 通过 control-plane `ProjectSessionView` 获取 `agentDialogPublicBaseUrl`、`agentDialogSessionId` 和 `runtimeAccess.authMode`。
- `POST /projects` 只创建项目元数据和固定 provider，不返回 `agentDialogPublicBaseUrl`，也不触发 OpenSandbox 创建。
- `GET /projects` 返回项目列表卡片 DTO，至少包含 `provider`、`runnerMode`、`sandboxStatus`、`lastError` 和 `lastEditedAt`。
- `POST /projects/{projectId}/session` 是 Web 进入项目工作台时调用 Java control-plane 的运行态创建/恢复接口，不是 agent-dialog 接口。
- Web 不在 session 创建请求中覆盖 provider。
- Web 不因为项目创建成功而自动连接 `agent-dialog`。
- Web 运行期消息、interrupt、approval、transcript 和 SSE 直接调用 `agent-dialog`。
- Web 不调用 OpenSandbox。
- Web 不保存 provider key。
- Web 不接触 `AGENT_DIALOG_TOKEN`。
- API 错误统一转为 `AppError`，UI 使用 `Alert` 或 `toast()` 展示。

`ProjectSessionView` 分为四段：

- `project`：左侧项目列表和标题使用，包含项目固定 provider 和派生 runnerMode。
- `session`：provider、runner、状态和 `agentDialogSessionId`。
- `sandbox`：workspace、sandbox 状态和 `agentDialogPublicBaseUrl`。
- `runtimeAccess`：内部 MVP 阶段固定为 `{ "authMode": "none" }`。
- `browserLease`：当前 tab 的 `browserClientId` 和是否接管了旧浏览器连接。

### SSE Client

`event-stream-client.ts` 使用浏览器 `EventSource` 连接：

```text
GET {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/events/stream?browserClientId={browserClientId}
```

规则：

- 内部 MVP 阶段 EventSource 不携带浏览器 token；后续安全阶段再设计 stream token 或 cookie。
- `browserClientId` 只用于单浏览器接管，不作为鉴权凭证。
- 使用浏览器原生 `Last-Event-ID` 机制。
- 断线时展示 `ConnectionStatus`。
- EventSource 建连失败、推流断开或持续错误时，Web 先调用 `GET /projects/{projectId}/session` 触发 control-plane 过期检测；如果返回 sandbox 不可用，再提示用户重新连接或等待后续 reset 能力。
- 收到 `browser_takeover` 时，关闭当前 EventSource，禁用 composer，并提示“该项目已在另一个浏览器中打开”。
- 收到 `connected` 更新 session snapshot。
- 收到 `heartbeat` 更新 lastSeenAt。
- 收到 `replay_gap` 后调用 transcript API 或展示恢复提示。
- 关闭或切换 session 时必须关闭旧 EventSource。

### AgentEvent Reducer

`event-reducer.ts` 将 SSE 事件归并成 UI 状态。

输入事件：

```text
connected
session_started
run_started
user_message
assistant_delta
assistant_message
reasoning
tool_started
tool_output
file_changed
approval_requested
approval_resolved
deferred_queue_changed
status
error
complete
heartbeat
replay_gap
```

输出状态：

```ts
interface SessionRuntimeState {
  connectionState: "connecting" | "connected" | "reconnecting" | "closed";
  processState: "idle" | "in_turn" | "waiting_approval" | "interrupting" | "failed" | "terminated";
  turns: ConversationTurn[];
  model?: string;
  availableModels: string[];
  selectedSkills: string[];
  contextUsage: ContextUsageView;
  activeRunId?: string;
  pendingApprovals: ApprovalRequest[];
  deferredMessages: DeferredMessage[];
  changedFiles: ChangedFile[];
  lastSeq?: number;
  replayGap: boolean;
}
```

归并规则：

- `assistant_delta` 追加到当前 assistant turn。
- `assistant_message` 结束或替换当前 assistant 文本。
- `tool_started` 创建工具行。
- `tool_output` 按 `toolCallId` 回填工具结果。
- `file_changed` 更新 changed files，并触发文件树刷新。
- `approval_requested` 添加到 pending approvals。
- `approval_resolved` 移除对应 approval。
- `deferred_queue_changed` 替换 deferred queue 展示。
- `status` 更新 model、availableModels、contextUsage、permissionMode 或 provider capability hint。
- `error` 生成系统行，并用 `Alert` 展示当前真实错误，不能只把状态切成“重连中”。
- `complete` 清理 active run，并把当前 streaming assistant turn 标记为完成。
- `browser_takeover` 设置 `connectionState=closed`，禁用 composer，并展示接管提示。

## 核心组件设计

### `AppShell`

职责：

- 管理主布局。
- 挂载 `Toaster`。
- 提供 project 和项目级 session 导航上下文。

shadcn 组件：

- `Sidebar`
- `Resizable`
- `Separator`
- `Tooltip`

### `ProjectSidebar`

职责：

- 项目列表。
- 新建项目入口。
- provider/status badge。

shadcn 组件：

- `Sidebar`
- `Button`
- `Badge`
- `ScrollArea`
- `Skeleton`
- `Empty`

### `ConversationView`

职责：

- 展示 turn 列表。
- 自动滚动到最新输出。
- 支持 replay gap 和 reconnect 提示。

shadcn 组件：

- `ScrollArea`
- `Card`
- `Badge`
- `Alert`
- `Skeleton`

约束：

- 不把每条消息做成大装饰卡片；`Card` 只用于 turn、approval、工具结果等明确信息单元。
- reasoning 默认折叠，使用 `Collapsible`。
- 工具输出长文本用 `ScrollArea` 和等宽字体。

### `MessageComposer`

职责：

- 输入用户消息。
- 发送、停止、加入队列。
- 根据 processState 显示可用操作。

shadcn 组件：

- `FieldGroup`
- `Field`
- `Textarea`
- `Button`
- `Select`
- `ToggleGroup`
- `Tooltip`
- `Spinner`

规则：

- 输入区采用 yepanywhere 风格：`Textarea` 在上，底部一行工具栏承载权限模式、附件、模型、`/` 工具、上下文用量和发送/停止按钮。
- `idle` 时主按钮为 Send。
- `in_turn` 时主按钮为 Queue，旁边显示 Stop。
- `waiting_approval` 时允许 Queue，但突出 approval panel。
- 空文本禁止发送。

### `ApprovalPanel`

职责：

- 显示工具批准请求。
- 支持 approve / deny。

shadcn 组件：

- `Alert`
- `Button`
- `Badge`
- `Separator`

字段：

- approvalId
- toolCallId
- toolName
- command / file path
- riskLevel
- reason

### `RightInspector`

职责：

- 文件树。
- 文件内容。
- 预览占位。
- 日志/运行状态。

shadcn 组件：

- `Tabs`
- `ScrollArea`
- `Button`
- `Badge`
- `Skeleton`
- `Alert`

## 状态管理

第一版使用：

- TanStack Query 管 REST 数据。
- React local state / reducer 管 SSE runtime state。
- URL 管 active project/session。
- `browserClientId` 保存在 `sessionStorage`，用于单项目单浏览器接管，不作为安全 token。

不引入：

- Redux。
- Zustand。
- WebSocket。
- IndexedDB 离线缓存。
- 前端权限系统。

## 路由设计

```text
/                         -> workspace default
/projects/new             -> project create page or dialog route
/projects/:projectId      -> project workspace
```

第一版可以将 `/` 自动跳转到最近项目或展示项目空态。

## 错误与空态

- 项目列表为空：使用 `Empty`，提供新建项目按钮。
- session 或 sandbox 创建失败：弹窗或 `toast()` 展示失败原因，表单内保留 `Alert`，composer 输入不清空。
- SSE 断线：顶部紧凑 `ConnectionStatus`。
- SSE 建连失败或推流持续错误：回查 control-plane session 后再展示运行环境不可用提示。
- `browser_takeover`：展示另一个浏览器已接管项目工作台，当前页面进入只读/断开状态。
- 预览：第一版展示“预览能力后续开放”占位，不发起 preview API。
- `replay_gap`：显示可恢复提示，并提供“加载 transcript 摘要”按钮。
- 文件读取失败：右侧 `Alert`。
- approval 失败：toast，并保留 approval panel。

## 测试设计

单元测试：

- `event-reducer.test.ts`
  - delta 聚合。
  - toolCallId 配对。
  - approval requested/resolved。
  - deferred queue 替换。
  - replay_gap 标记。

组件测试：

- `MessageComposer`
  - idle 可发送。
  - in_turn 显示 Queue + Stop。
  - 空文本禁用。
- `ApprovalPanel`
  - approve/deny 调用正确 action。
- `ConversationView`
  - tool row 正确回填 output。

端到端 smoke：

- mock control-plane。
- 创建项目。
- 打开项目工作台并创建 session。
- 发送消息。
- 接收 SSE：`connected -> run_started -> assistant_delta -> complete`。
- 触发 approval 并 approve。
- 触发 file_changed 后刷新文件树。

验证命令：

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web build
```

## 实施顺序建议

1. 创建 `apps/web` Vite React TS 项目。
2. 初始化 shadcn/ui，生成 `components.json` 和全局 CSS。
3. 添加第一版需要的 shadcn 组件。
4. 建立 API client、query keys 和事件类型。
5. 实现 `event-reducer` 并先写测试。
6. 实现 AppShell、ProjectSidebar、ConversationView、MessageComposer、RightInspector。
7. 接 mock control-plane 完成端到端前端 smoke。
8. 接真实 control-plane API。

后续待办：

- 实现真实项目运行预览，包括端口发现、URL bar、刷新/打开 controls、终端/控制台/输出 tab。

## 验收标准

1. `apps/web` 使用 React + Vite + TypeScript。
2. `apps/web` 使用 shadcn/ui，并包含 `components.json`。
3. 页面首屏是项目管理首页，不是 landing page。
4. Web 只通过 control-plane 创建/读取项目运行态；运行期直连 agent-dialog，不调用 OpenSandbox server API。
5. SSE 事件通过 reducer 转为 turn-based UI。
6. 工具事件按 `toolCallId` 配对。
7. approval 能完成 Web -> agent-dialog 闭环。
8. 文件树能在 `file_changed` 后刷新。
9. 同一项目第二个浏览器打开时，旧浏览器收到 `browser_takeover` 并中断连接。
10. 预览第一版只展示占位和待办，不调用 preview API。
11. shadcn skill 规则写入文档并在实现阶段作为约束。
12. Web 实现参照 `docs/assets/web/2026-05-07-web-project-management-home-reference.png` 和 `docs/assets/web/2026-05-07-web-project-workspace-reference.png`。
13. README 登记本文档和参考图入口。

# 2026-04-29 项目对话式工作台设计

## 1. 背景

当前 `apps/web` 已具备项目创建、任务创建、AI 生成计划、确认执行、日志、文件、预览和部署入口，但主要功能仍集中在 `ProjectWorkbenchPanel` 一个大组件中。页面的交互重心仍偏向：

```text
项目 -> 任务 -> 执行 -> 日志/文件/预览/部署
```

这与最新 Coze 项目观察结论不一致。Coze 的核心体验是项目内连续对话事件流：

```text
进入项目 -> 输入自然语言需求 -> Agent 在对话中规划/读文件/执行/验证 -> 右侧预览或部署结果联动更新
```

因此本阶段需要优先调整 `apps/web` 的页面结构和组件边界，让用户第一眼看到的是项目对话工作台，而不是任务执行面板。

## 2. 目标

1. 将 `ProjectWorkbenchPanel` 拆成更清晰的工作台模块：
   - `ProjectConversationPanel`：左侧项目对话、AI 输入、计划/执行入口。
   - `ProjectFileExplorer`：中间常驻工作区文件树和文件内容。
   - `ProjectRuntimePanel`：右侧预览、部署、终端/输出/日志联动区。
   - `ProjectTaskRail`：后台任务流水和后续 task 创建入口。
2. 调整 `WorkbenchPage` 布局：
   - 左侧为项目侧边栏，包含项目列表、项目创建、后台任务流水。
   - 主区域为三栏工作台：对话、文件、运行结果。
3. 保留既有 API 与用户能力：
   - 不改 Java/TypeScript control-plane 接口。
   - `AI 生成计划`、`确认并执行计划`、`AI 执行`、`运行任务` 继续可用。
   - 文件、日志、预览、部署历史继续可用。
4. 让 `pi-agent` 规划结果以对话上下文方式呈现：
   - planning strategy、steps、command 出现在对话面板中。
   - 任务中心只作为后台执行流水，不再抢占主体验。

## 3. 非目标

1. 不新增真实路由系统，不在本阶段引入 React Router。
2. 不新增后端 project-level conversation API。
3. 不改变 Task 数据模型或后端 API。
4. 不实现完整 Coze 级在线 IDE，只做当前能力的结构化重排。
5. 不引入复杂权限、多租户或在线部署域名能力。

## 4. 页面结构

本阶段布局：

```text
WorkbenchPage
  ProjectSidebar
    ProjectListPanel
    ProjectCreatePanel
    ProjectTaskRail
  ProjectWorkspacePanel
    ProjectConversationPanel
    ProjectFileExplorer
    ProjectRuntimePanel
```

桌面端目标：

```text
| 项目侧边栏 | 对话主流程 | 文件树/内容 | 预览/部署/日志 |
```

移动端目标：

```text
项目侧边栏
对话主流程
文件树/内容
预览/部署/日志
```

## 5. 组件职责

### ProjectConversationPanel

负责项目内自然语言主流程：

1. 展示项目名、当前 task、状态 badge。
2. 展示 `conversationMessages`。
3. 当有 `aiPlanning` 时展示 strategy、steps、command。
4. 底部固定输入区包含：
   - AI 输入 textarea。
   - 命令 input。
   - `AI 生成计划`。
   - `确认并执行计划`。
   - `AI 执行`。
   - `运行任务`。
5. 保留 `计划待确认` 状态提示。

### ProjectFileExplorer

负责工作区文件上下文：

1. 展示 `workspaceRootPath`。
2. 展示 `workspaceFiles`。
3. 点击文件读取内容。
4. 展示选中文件内容。
5. 空状态显示“暂无文件”。

### ProjectRuntimePanel

负责右侧运行结果：

1. 使用 shadcn `Tabs` 分为：
   - `预览`
   - `部署`
   - `输出`
   - `日志`
2. `预览` tab 展示 iframe 或 missing/loading 状态。
3. `部署` tab 展示最新部署、审计快照和部署历史。
4. `输出` tab 展示 stdout/stderr。
5. `日志` tab 展示 runtime logs。

### ProjectTaskRail

负责后台任务流水：

1. 展示当前项目下 task 列表。
2. 支持选择 task。
3. 支持创建后续 task。
4. UI 文案明确其是“后台任务流水”，不是主交互入口。

## 6. 数据流

本阶段不改 `useWorkbenchPage` 的核心数据来源，只调整传参边界：

```text
useWorkbenchPage
  -> WorkbenchPage
    -> ProjectTaskRail
    -> ProjectWorkspacePanel
      -> ProjectConversationPanel
      -> ProjectFileExplorer
      -> ProjectRuntimePanel
```

执行链路保持不变：

```text
AI 生成计划 -> /tasks/:id/ai-plan -> planning -> planPending
确认并执行计划 -> /tasks/:id/run-command -> logs/files/conversations
AI 执行 -> /tasks/:id/ai-run -> planning + execution -> logs/files/conversations
```

## 7. 测试策略

本阶段先写失败测试，再实现：

1. 页面结构测试：
   - 渲染后能看到 `项目对话`、`工作区文件`、`运行面板`。
   - 后台任务区域显示 `后台任务流水`。
2. 对话主体验测试：
   - `AI 生成计划` 后，planning strategy 和 `计划待确认` 出现在对话面板。
   - 不应立即调用 `/run-command`。
3. 运行面板测试：
   - 执行后仍能看到 stdout、logs、文件内容。
   - `预览`、`部署`、`输出`、`日志` tab 存在。
4. 构建验证：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`

## 8. 风险与缓解

1. 风险：拆分组件时 props 变多，类型维护困难。
   - 缓解：先保留现有 hook 数据形态，组件只按视觉区域拆分，不同时重写状态机。
2. 风险：测试依赖中文文案，后续文案调整会影响测试。
   - 缓解：测试只覆盖关键结构和关键入口文案，不覆盖装饰性描述。
3. 风险：shadcn `Tabs` 未安装导致构建失败。
   - 缓解：使用 shadcn CLI 安装 `tabs`，并保持 `TabsTrigger` 必须位于 `TabsList` 内。
4. 风险：移动端四栏挤压。
   - 缓解：桌面使用 CSS grid，窄屏自动单列堆叠。

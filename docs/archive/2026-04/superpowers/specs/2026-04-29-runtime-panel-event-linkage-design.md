# 项目对话事件驱动运行面板联动设计文档

日期：2026-04-29

## 背景

`apps/web` 已实现项目对话事件流卡片（`user_message`、`planning_result`、`runtime_command`、`runtime_output`、`test_result`），但右侧运行面板（预览/部署/输出/日志）仍是局部组件内状态，主要依赖用户手动切换。

这会导致一个体验断层：左侧对话已经出现新的执行/部署结果，但右侧仍停留在旧 tab，用户需要额外操作才能看到关键结果，不符合 Coze 式“对话主路径驱动工作台联动”的体验。

## 目标

1. 把运行面板 tab 状态从 `ProjectRuntimePanel` 局部状态提升到页面级（`useWorkbenchPage`）。
2. 对话消息刷新后，依据最新事件自动建议右侧 tab：
   - 最新事件为 `runtime_output` 或 `test_result` 时切换到 `output`
   - 最新事件为 `deployment_event` 时切换到 `deploy`
3. 保留用户手动切换优先级：用户仍可随时点击 tab 或按钮切换。
4. 在事件映射层补充 `deployment_event` 识别（基于 result 文本关键词）。

## 非目标

1. 不引入 SSE/WebSocket 流式事件通道。
2. 不调整 Java API、数据库或 runtime-agent 接口。
3. 不实现完整“每类事件都联动右侧特定子视图”的复杂路由，仅覆盖最关键的 output/deploy 联动。

## 设计

### 1) 新增运行面板 tab 类型

在 `types/workbench.ts` 增加：

```ts
export type RuntimePanelTab = "preview" | "deploy" | "output" | "logs";
```

### 2) 事件映射层增加联动建议

在 `lib/workbench/conversation-events.ts`：

1. 对 `result` 消息增加 `deployment_event` 识别：
   - 包含 `deploy` / `deployment` / `发布` / `上线` 关键词时映射为 `deployment_event`
2. 新增 `suggestRuntimePanelTabByMessages(messages)`：
   - 使用 `toConversationEvents(messages)` 获取最新事件
   - 依据最新事件类型返回建议 tab：
     - `deployment_event -> deploy`
     - `runtime_output | test_result -> output`
     - 其他返回 `null`

### 3) 运行面板改为受控组件

在 `ProjectRuntimePanel`：

1. 删除内部 `useState(activeTab)`。
2. 改为接收：
   - `activeTab: RuntimePanelTab`
   - `onActiveTabChange(tab: RuntimePanelTab)`
3. 预览/部署按钮点击仍会切到对应 tab，但通过 `onActiveTabChange` 统一更新上层状态。

### 4) 页面级状态协调

在 `useWorkbenchPage`：

1. 新增 `runtimePanelTab` 状态，默认 `"preview"`。
2. 在关键交互中维持直觉联动：
   - 预览入口触发时切 `preview`
   - 部署入口触发时切 `deploy`
   - 命令执行和 AI 执行完成后切 `output`
3. 在 `refreshTaskConversations` 后调用 `suggestRuntimePanelTabByMessages`：
   - 若返回建议 tab，覆盖当前 tab。

在 `WorkbenchPage` / `ProjectWorkbenchPanel` 透传该状态与 setter 到 `ProjectRuntimePanel`。

## 测试策略

1. 在 `App.test.tsx` 新增断言覆盖：
   - AI 执行后自动选中 `输出` tab；
   - 对话消息中出现 deployment 关键词后自动选中 `部署` tab。
2. 运行：
   - `pnpm --filter @vibe-work/web test -- App.test.tsx`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `pnpm run test:control-plane-java`
   - `pnpm run build:control-plane-java`

## 验收标准

1. 运行面板 tab 状态由页面级统一管理。
2. 对话刷新后，`runtime_output/test_result` 能联动切到 `输出`。
3. 对话刷新后，部署相关 result 能识别为 `deployment_event` 并联动切到 `部署`。
4. 前端测试和构建、Java 回归测试与构建通过。

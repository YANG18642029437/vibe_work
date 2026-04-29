# 项目对话事件流展示设计文档

日期：2026-04-29

## 背景

当前 `apps/web` 已经具备项目级 `发送` 入口，用户可以在项目上下文中直接输入自然语言需求并触发 Java control-plane 创建 task、调用 pi-agent 规划和 runtime 执行。

但项目对话面板仍然把 task conversation 以 `role · kind · time + content` 的方式平铺展示，用户感知仍偏“后台日志列表”，还没有形成 Coze 项目页观察中强调的连续对话事件流。

本阶段目标是在不改数据库、不改 Java API 的前提下，把已有 `prompt/plan/command/result` 消息映射为前端可读的结构化事件：

```text
user_message
assistant_thought
planning_result
runtime_command
runtime_output
test_result
deployment_event
```

第一阶段先覆盖现有后端已产生的消息：

```text
prompt -> user_message
plan -> planning_result
command -> runtime_command
result -> runtime_output / test_result
```

## 目标

1. 前端新增 conversation event 映射层，负责把后端 `TaskConversationMessage` 转成 UI 事件。
2. 项目对话面板不再直接渲染原始 `role/kind`，而是渲染结构化事件卡片。
3. 每条事件展示：
   - 事件类型，例如 `planning_result`
   - 中文标题，例如 `规划结果`
   - 简短说明
   - 原始内容
   - 时间戳
4. `plan` 事件额外解析 `strategy=` 和 `command=`，便于用户快速看懂规划。
5. `result` 事件根据内容识别：
   - 含 `test` / `passed` / `failed` 等关键词时展示为 `test_result`
   - 默认展示为 `runtime_output`
6. 保持任务中心仍为后台流水，主体验继续向“项目对话驱动”靠拢。

## 非目标

1. 不新增 Java 数据表或字段。
2. 不新增 SSE/WebSocket 流式接口。
3. 不实现真正的 `assistant_thought/file_read_event/code_reference/deployment_event` 后端生产链路。
4. 不改变现有 `TaskConversationMessage.kind` 枚举。
5. 不调整 sandbox 执行链路。

## 前端设计

### 类型

在 `apps/web/src/types/workbench.ts` 中新增：

```ts
export type ConversationEventType =
  | "user_message"
  | "assistant_thought"
  | "planning_result"
  | "code_reference"
  | "command_suggestion"
  | "runtime_command"
  | "runtime_output"
  | "test_result"
  | "deployment_event";

export interface ConversationEvent {
  id: string;
  taskId: string;
  type: ConversationEventType;
  title: string;
  description: string;
  content: string;
  createdAt: string;
  role: TaskConversationMessage["role"];
  rawKind: TaskConversationMessage["kind"];
  metadata?: Record<string, string>;
}
```

### 映射层

新增：

```text
apps/web/src/lib/workbench/conversation-events.ts
```

职责：

1. `toConversationEvent(message)`：单条消息映射。
2. `toConversationEvents(messages)`：批量映射。
3. `parseKeyValueContent(content)`：从 `strategy=... | command=...` 这类内容中提取 metadata。

### UI 组件

新增：

```text
apps/web/src/components/workbench/conversation-event-card.tsx
```

职责：

1. 根据 event type 选择图标与视觉语义。
2. 渲染事件类型、标题、说明、metadata、原始内容。
3. 避免把事件渲染逻辑继续堆在 `project-conversation-panel.tsx`。

### ProjectConversationPanel

修改：

1. 使用 `toConversationEvents(conversationMessages)`。
2. 使用 `ConversationEventCard` 渲染消息。
3. 空状态说明改为“对话事件流”。
4. 保留底部输入和高级执行按钮。

## 测试策略

1. `App.test.tsx`
   - 在现有 task conversation 用例中断言 `planning_result`、`runtime_command`、`runtime_output` 可见。
   - 在项目级 ai-chat 用例中断言 `user_message` 和 `runtime_output` 可见。
2. `web build`
   - 验证类型与生产构建通过。

本阶段不涉及 Java 后端与 sandbox 执行链路变更，因此不要求新增 Docker/K8s smoke；仍保留 Java test/build 作为回归验证。

## 验收标准

1. 项目对话区域展示结构化事件类型，而不是只展示 `role · kind`。
2. planning 事件能展示 `strategy` 和 `command` metadata。
3. runtime 执行结果在对话中以 `runtime_output` 事件出现。
4. 前端测试、前端构建、Java 回归测试和 Java 构建通过。

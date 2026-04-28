# Task 对话时间线设计（AI Conversation Timeline）

日期：2026-04-28

## 背景

当前工作台具备 AI 执行入口，但缺少“任务级对话历史”展示。用户无法在同一 task 下回看：

1. 输入的自然语言诉求；
2. AI 规划策略与生成命令；
3. 命令执行结果与状态变化。

这与 Coze Code 风格中的“对话可追溯 + 执行过程可解释”仍有差距。

## 目标

1. 为每个 task 增加轻量对话时间线能力（内存账本）。
2. 在 `run-command` 与 `ai-run` 路径自动写入对话事件。
3. 提供 `GET /tasks/:id/conversations` 查询接口。
4. 前端新增对话面板，支持按当前 task 展示消息流。

## 非目标

1. 不引入数据库持久化（保持 MVP 内存模型）。
2. 不实现复杂多轮 LLM 推理，仍保持 rule-based planning。
3. 不引入实时 websocket 推送。

## 数据模型

`TaskConversationMessage`：

- `messageId: string`
- `taskId: string`
- `role: "user" | "assistant" | "system"`
- `kind: "prompt" | "plan" | "command" | "result"`
- `content: string`
- `createdAt: string`

## API 设计

### `GET /tasks/:id/conversations?limit=100`

返回：

```json
{
  "task": { "...": "TaskRecord" },
  "messages": [{ "...": "TaskConversationMessage" }]
}
```

约束：

- task 不存在时返回 `TASK_NOT_FOUND`。
- `limit` 缺省 100，限制 1..200。

## 后端方案

1. 新增 `task-conversation-store.ts`（内存存储 + 追加 + 列表）。
2. `server-context` 注入 `taskConversationStore`。
3. 在 `run-command`：
   - 记录 `command` 消息；
   - 执行后记录 `result` 消息（exit code + stdout/stderr 摘要）。
4. 在 `ai-run`：
   - 记录 `prompt`（user）；
   - 记录 `plan`（assistant）；
   - 执行结果统一由 `run-command` 编排侧写入 `result`。
5. 新增 `GET /tasks/:id/conversations` 路由。

## 前端方案

1. `types.ts` 增加 `TaskConversationMessage` / `TaskConversationResult`。
2. `api.ts` 增加 `readTaskConversations(taskId, limit)`。
3. `App.tsx` 在 task 切换、run、ai-run 后刷新 conversation。
4. `project-workbench-panel.tsx` 增加“AI 对话”卡片展示消息流。

## 验收标准

1. `ai-run` 后可在当前 task 看见 prompt/plan/command/result 消息。
2. 手动 `run-command` 后可在当前 task 看见 command/result 消息。
3. control-plane/web 测试与构建通过。
4. 涉及 sandbox 执行链路变更，Docker/K8s smoke 通过。

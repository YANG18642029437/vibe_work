# 项目对话 SSE 实时流设计文档

日期：2026-04-29

## 背景

当前项目工作台已经把主入口收敛为 `发送`，并在执行中通过 1s 轮询刷新对话事件。  
这解决了“执行后才刷新”的一部分问题，但交互上仍然偏“轮询拉取”，不是 Coze 风格的连续事件流感受。

为进一步贴近“对话中规划/执行/回显”的体验，本阶段引入最小可验证 SSE（Server-Sent Events）链路：

1. Java control-plane 提供 task conversation 增量事件流接口。
2. Web 在选中 task 后建立 `EventSource` 订阅，实时接收新增消息。
3. 在浏览器不支持或连接失败时，自动回退现有轮询策略，保证稳定性。

## 目标

1. 新增 Java API：`GET /tasks/{id}/conversations/stream`（`text/event-stream`）。
2. 支持 `afterId` 增量游标，避免重复推送历史消息。
3. Web 对话面板优先走 SSE 订阅，新增消息到达后立即更新左侧事件流和右侧面板联动。
4. Busy 状态下不再以 1s 定时轮询为主策略（仅作为 SSE 不可用时兜底）。
5. 变更覆盖文档、测试、构建验证、handover 和记要。

## 非目标

1. 不引入 WebSocket。
2. 不重写 runtime-agent 执行协议（仍保持当前 `/exec` 请求模型）。
3. 不在本阶段实现“逐行 stdout/stderr 真正流式输出”；本阶段聚焦“对话事件实时送达”。
4. 不改 Task / Conversation 的业务语义（`kind` 体系保持兼容）。

## 方案设计

## 1) Java：Conversation 增量查询能力

在 MyBatis 层新增按自增主键 `id` 增量读取：

- `TaskConversationMapper.selectAfterIdByTaskId(taskId, afterId, limit)`

查询规则：

- 仅返回 `id > afterId` 的消息。
- `ORDER BY id ASC`，保证事件顺序稳定。
- 限制上限（例如 200）防止单次返回过大。

Service 层新增：

- `TaskConversationService.listAfterId(taskId, afterId, limit)`

## 2) Java：SSE 接口

新增接口：

- `GET /tasks/{id}/conversations/stream?afterId=0&pollIntervalMs=500&maxDurationMs=60000`

行为：

1. 校验 task 存在。
2. 创建 `SseEmitter`。
3. 在后台循环：
   - 增量查询 `id > cursor` 的消息。
   - 有新消息时发送 `event: conversation`，payload 为 `{ task, messages, cursor }`。
   - 无新消息时发送 `event: heartbeat`，payload 为 `{ taskId, cursor }`（降低断链概率，并给前端保活信号）。
4. 达到最大持续时长后主动 `complete`，由前端自动重连。

消息结构中追加 `id` 字段（前端作为游标，兼容已有字段）。

## 3) Web：EventSource 订阅

新增 API 工具：

- `subscribeTaskConversations(taskId, { afterId, onConversation, onError })`

页面行为：

1. 选中 task 后启动 SSE。
2. 收到 `conversation` 事件后：
   - 合并去重消息（按 `id` / `messageId`）。
   - 更新 `conversationMessages`。
   - 更新 `conversationCursor`。
   - 触发 `suggestRuntimePanelTabByMessages` 联动。
3. SSE 断开或不可用时回退到原 1s 轮询（仅在 busy + selectedTask 下启用）。
4. task 切换、组件卸载时关闭旧连接，避免泄漏。

## 4) 兼容性与风险控制

1. SSE 与轮询并存，SSE 优先、轮询兜底，避免因浏览器/网络波动导致对话不可见。
2. 增量查询以数据库 `id` 为游标，避免仅用 `createdAt` 造成同时间戳丢消息。
3. SSE 循环参数受控（`pollIntervalMs`、`maxDurationMs` 限幅），避免线程长期占用。

## 测试策略

## Java

1. `TaskConversationServiceImplTest`（或等价 controller/service 单测）：
   - `listAfterId` 返回顺序与边界正确。
2. `ProjectTaskControllerTest`：
   - `conversations` 返回消息包含 `id`。
   - `conversationsStream` 在有新消息时发送 `conversation` 事件（可通过 mock + emitter 验证）。

## Web

1. `App.test.tsx`：
   - 模拟 `EventSource` 推送 `conversation` 事件，断言 UI 立即展示新增事件。
2. 回归现有事件流/按钮简化相关用例，确保无回归。

## 构建与回归

- `pnpm --filter @vibe-work/web test`
- `pnpm --filter @vibe-work/web build`
- `pnpm run test:control-plane-java`
- `pnpm run build:control-plane-java`
- `git diff --check`

## 验收标准

1. 在项目工作台触发 AI 执行后，新增对话事件可在请求完成前后连续出现，不依赖“完成后整页刷新”。
2. 控制面 SSE 接口可稳定返回 `conversation/heartbeat` 事件，且支持游标续传。
3. 前端在 SSE 不可用时仍可通过轮询拿到结果，不影响功能可用性。
4. 文档（spec/plan/summary/handover/README 索引）和测试记录齐全。

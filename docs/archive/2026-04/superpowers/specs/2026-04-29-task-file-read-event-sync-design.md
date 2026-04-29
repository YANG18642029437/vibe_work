# Task 文件读取事件同步设计文档

日期：2026-04-29

## 背景

当前项目工作台已经支持 `file_read_event` 事件类型和展示样式，但真实链路里该事件尚未由后端文件读取接口产出。用户在工作区点击文件后，左侧对话流无法稳定看到“读取文件”事件，和 Coze 的对话式编程体验仍有差距。

## 目标

1. Java control-plane 在 `GET /tasks/{id}/files/read` 成功读取文件后，追加一条 `file_read_event` 到 task conversation。
2. Web 工作台在用户打开文件后主动刷新当前 task 对话流，使新事件即时展示。
3. 保持现有 API 返回结构兼容，不改数据库结构。

## 非目标

1. 不新增 SSE / WebSocket 实时流。
2. 不改 `GET /tasks/{id}/files/list` 的行为。
3. 不引入复杂文件 diff 或文件内容摘要分析。

## 方案

### 1. Java 事件产出

在 `ProjectTaskController#readTaskFile` 成功读取 runtime 文件后，追加：

- role: `assistant`
- kind: `file_read_event`
- content: `path=<path> | source=workspace.file_open`

写入时机：

1. `taskExecutionBiz.resolveTaskWithSandbox(taskId)` 成功；
2. `sandboxService.callRuntime(..., "/files/read?...")` 成功；
3. 组装 response 前写入 conversation。

异常行为：

- 若 runtime 文件读取失败，保持原错误路径，不写入事件。

### 2. 前端即时回显

在 `useWorkbenchPage#openWorkspaceFile` 文件读取成功后，调用 `refreshTaskConversations(taskId)`。

这样用户在中间文件树点击文件时，左侧对话区会立即出现 `file_read_event` 卡片，而不用等待下次 AI 执行或切换任务。

## 测试策略

1. Java 单测：
   - 新增 `readTaskFileAppendsFileReadConversationEvent`。
   - 验证 `TaskConversationService.append(..., "file_read_event", ...)` 被调用。
2. Web 回归：
   - 维持现有 `App.test.tsx` 与 API 测试通过，覆盖文件读取主路径。
3. 构建验证：
   - `web test/build`
   - `control-plane-java test/build`
   - `git diff --check`

## 验收标准

1. `/tasks/{id}/files/read` 成功后 conversation 中可看到 `file_read_event`。
2. 用户点击文件后，前端无需切换页面即可看到事件回显。
3. 前后端测试与构建通过。

# 项目对话式工作台

## 定位

本主题合并 task conversation、项目级对话工作台、结构化事件流、运行面板联动、富事件、文件读取事件、入口收敛和 SSE 实时流。它是最接近 Coze Code 体验的用户主路径。

## 页面结构

- 左侧：项目列表、任务流水、项目状态。
- 中间：项目级 AI 对话和结构化事件卡片。
- 右侧：工作区文件、预览、部署、输出、日志等运行面板。

## 事件体系

已支持的语义化 conversation kind：

- `user_message`
- `assistant_thought`
- `planning_result`
- `command_suggestion`
- `runtime_command`
- `runtime_output`
- `test_result`
- `deployment_event`
- `file_read_event`
- `code_reference`

前端会把 prompt、plan、command、result 等后端消息映射为事件卡片，并根据事件自动联动运行面板 tab。

## 实时链路

当前基线已完成项目对话 SSE：

- Java API：`GET /tasks/{id}/conversations/stream`
- 游标：`afterId`
- 事件：`ready`、`conversation`、`heartbeat`
- 前端：`EventSource` 优先订阅，连接失败时 busy 期间回退 1s 轮询。

## 文件与运行面板联动

- 打开 workspace 文件后，后端追加 `file_read_event`。
- runtime 输出或测试事件会切换到输出 tab。
- deployment 事件会切换到部署 tab。
- 预览和部署按钮会主动切换对应 tab。

## 当前边界

- SSE 推送 conversation 事件，不是 runtime stdout/stderr 逐行流。
- 项目对话已经收敛为主入口，但高级调试区仍保留低层命令入口。
- 文件编辑保存属于后续 workspace storage management 现场，未提交文档未纳入本次合并。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-conversation-timeline-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-conversation-timeline.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-conversation-timeline-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-workspace-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-workspace.md`
- `docs/archive/2026-04/summaries/2026-04-29-project-conversation-workspace-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-event-stream-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-event-stream.md`
- `docs/archive/2026-04/summaries/2026-04-29-project-conversation-event-stream-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-runtime-panel-event-linkage-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-runtime-panel-event-linkage.md`
- `docs/archive/2026-04/summaries/2026-04-29-runtime-panel-event-linkage-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-control-plane-rich-conversation-events-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-control-plane-rich-conversation-events.md`
- `docs/archive/2026-04/summaries/2026-04-29-control-plane-rich-conversation-events-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-task-file-read-event-sync-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-task-file-read-event-sync.md`
- `docs/archive/2026-04/summaries/2026-04-29-task-file-read-event-sync-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-entry-simplification-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-entry-simplification.md`
- `docs/archive/2026-04/summaries/2026-04-29-project-conversation-entry-simplification-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-project-conversation-sse-live-stream-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-project-conversation-sse-live-stream.md`
- `docs/archive/2026-04/summaries/2026-04-29-project-conversation-sse-live-stream-summary.md`

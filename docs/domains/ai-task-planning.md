# AI 任务规划与执行入口

## 定位

本主题合并 Task / Project 级 AI 规划、执行和计划确认链路。它描述用户自然语言如何变成 planning、command、execution 和 conversation events。

## 入口类型

- `POST /tasks/{id}/ai-plan`：只生成 planning，不立即执行命令。
- `POST /tasks/{id}/ai-run`：生成 planning 并执行建议命令。
- `POST /projects/{id}/ai-chat`：项目级对话入口，可自动创建或切换 task。
- 计划确认模式：`AI 生成计划` 后进入待确认状态，用户可编辑命令，再点击确认执行。

## 规划模型

planning 至少包含：

- `strategy`：自然语言策略说明。
- `command`：建议执行命令。
- `files` 或 `codeReferences`：候选文件引用。
- `fallback` 信息：pi-agent 不可用时 Java rule-based 兜底。

长期方向是所有 AI provider、prompt、schema 和 runtime/session 逻辑进入 `apps/pi-agent`，Java control-plane 只做领域编排和 fallback。

## 前端体验

- 主对话入口收敛为 `发送`。
- `AI 生成计划` 和 `执行命令` 保留在高级调试区。
- `确认并执行计划` 仅在 `planPending` 时展示。
- 执行后刷新 task、文件、日志、预览、部署和 conversation events。

## 当前边界

- Java 保留 rule-based fallback，但不应继续扩展 provider 复杂逻辑。
- planning 命令仍是 MVP 级建议，不是完整多步自动任务系统。
- 更复杂的工具调用、资源加载和 session 编排应在 `apps/pi-agent` 里演进。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-ai-run-entry-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-ai-run-entry.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-ai-run-entry-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-task-ai-plan-entry-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-task-ai-plan-entry.md`
- `docs/archive/2026-04/summaries/2026-04-29-task-ai-plan-entry-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-task-plan-confirm-run-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-task-plan-confirm-run.md`
- `docs/archive/2026-04/summaries/2026-04-29-task-plan-confirm-run-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-project-ai-chat-entry-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-project-ai-chat-entry.md`
- `docs/archive/2026-04/summaries/2026-04-29-project-ai-chat-entry-summary.md`

# Task 对话时间线 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 增加可回看的 AI 对话时间线，打通 prompt/plan/command/result 的页面可视化链路。

**Architecture:** control-plane 新增 conversation store 与查询 API；web 新增 conversation client + 面板展示。

**Tech Stack:** TypeScript、Fastify、React、Vitest、Docker/K8s。

---

## File Structure

- Add: `apps/control-plane/src/task-conversation-store.ts`
- Modify: `apps/control-plane/src/server-context.ts`
- Modify: `apps/control-plane/src/server.ts`
- Modify: `apps/control-plane/src/task-execution.ts`
- Modify: `apps/control-plane/src/routes/task-routes.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`
- Modify: `apps/web/src/types.ts`
- Modify: `apps/web/src/api.ts`
- Modify: `apps/web/src/api.test.ts`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/App.test.tsx`
- Add: `docs/superpowers/specs/2026-04-28-task-conversation-timeline-design.md`
- Add: `docs/superpowers/plans/2026-04-28-task-conversation-timeline.md`
- Add: `docs/summaries/2026-04-28-task-conversation-timeline-summary.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`

### Task 1：后端 conversation API

- [x] 新增 `task-conversation-store`，支持 append/list。
- [x] `run-command` / `ai-run` 自动写入 conversation 消息。
- [x] 新增 `GET /tasks/:id/conversations` 并补全测试。

### Task 2：前端对话面板

- [x] 扩展 web 类型与 API client。
- [x] task 切换/执行后刷新对话数据。
- [x] 在工作台新增“AI 对话”面板。

### Task 3：验证

- [x] `pnpm --filter @vibe-work/control-plane test`
- [x] `pnpm --filter @vibe-work/control-plane build`
- [x] `pnpm --filter @vibe-work/web test`
- [x] `pnpm --filter @vibe-work/web build`
- [x] `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
- [x] `docker build -t vibe-work-runtime-agent:local .`
- [x] 启动 control-plane 并执行 conversation 链路 smoke（ai-run + conversations + sandbox delete）。

### Task 4：文档与提交流程

- [x] 更新 README、索引、handover。
- [x] 阶段完成后 `git commit` + `git push` 当前分支。

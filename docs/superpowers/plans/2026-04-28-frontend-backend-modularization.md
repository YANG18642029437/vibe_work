# 前后端模块拆分 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按用户要求完成 control-plane 与 web 的模块拆分，消除核心单文件堆积风险，同时保持能力不变。

**Architecture:** 后端采用“context + routes + domain service”拆分；前端采用“state orchestration + panel components + ui helpers”拆分。

**Tech Stack:** Fastify、TypeScript、React、Vite、shadcn、Vitest、Go runtime-agent、Docker/K8s。

---

## File Structure

- Modify: `apps/control-plane/src/server.ts`
- Add: `apps/control-plane/src/server-context.ts`
- Add: `apps/control-plane/src/parsers.ts`
- Add: `apps/control-plane/src/ai-planning.ts`
- Add: `apps/control-plane/src/deployments.ts`
- Add: `apps/control-plane/src/task-execution.ts`
- Add: `apps/control-plane/src/routes/task-routes.ts`
- Add: `apps/control-plane/src/routes/sandbox-routes.ts`
- Modify: `apps/web/src/App.tsx`
- Add: `apps/web/src/workbench-constants.ts`
- Add: `apps/web/src/workbench-formatters.ts`
- Add: `apps/web/src/components/workbench/project-list-panel.tsx`
- Add: `apps/web/src/components/workbench/project-create-panel.tsx`
- Add: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Add: `docs/superpowers/specs/2026-04-28-frontend-backend-modularization-design.md`
- Add: `docs/superpowers/plans/2026-04-28-frontend-backend-modularization.md`
- Add: `docs/summaries/2026-04-28-frontend-backend-modularization-summary.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Modify: `README.md`

### Task 1：后端模块化重构

- [x] 抽离 `server-context`、`parsers`、`ai-planning`、`deployments`、`task-execution` 模块。
- [x] 拆分 `task-routes` 与 `sandbox-routes`。
- [x] 将 `server.ts` 收敛为服务装配入口（路由注册、GC hook、错误处理）。

### Task 2：前端模块化重构

- [x] 抽离工作台常量与格式化工具。
- [x] 抽离项目列表、项目创建、工作台主视图组件。
- [x] 将 `App.tsx` 收敛为状态与流程编排层，避免单文件堆积视图。

### Task 3：回归验证

- [x] `pnpm --filter @vibe-work/control-plane test`
- [x] `pnpm --filter @vibe-work/control-plane build`
- [x] `pnpm --filter @vibe-work/web test`
- [x] `pnpm --filter @vibe-work/web build`
- [x] `cd apps/runtime-agent && PATH=\"/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH\" go test ./...`
- [x] `docker build -t vibe-work-runtime-agent:local .`
- [x] 启动 control-plane（8340）并执行 task run-command + files/read + logs + delete sandbox smoke。

### Task 4：文档与交付

- [x] 新增设计文档、执行计划、总结文档。
- [x] 更新 README、plan/summary 索引和 handover 留痕。
- [ ] 阶段完成后执行 `git commit` 与 `git push` 当前分支。

# Workspace Preview Profile Editing And Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复预览设置页 Run Profile 新增/编辑体验，并让 agent-dialog 的启动状态和停止动作以真实进程事实为准。

**Architecture:** Web 继续通过完整 RunProfileIndex 保存配置，新增本地 draft profile 并提交到现有 PUT API。agent-dialog 的 RunProfileProcessManager 增加 health check 和停止等待逻辑，runtime-state 只记录确认过的状态。

**Tech Stack:** React 19、TanStack Query、shadcn/radix UI、Fastify、Node child_process、Vitest。

---

### Task 1: Web Profile 表单与新增入口

**Files:**
- Modify: `apps/web/src/components/preview/workspace-preview-settings-panel.tsx`
- Modify: `apps/web/src/components/preview/run-profile-form.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/src/components/preview/workspace-preview-settings-panel.test.tsx`

- [x] 写失败测试：点击“添加自定义 Profile”后新增并选中默认 profile；修改类型、运行模式、协议和环境变量后保存。
- [x] 运行测试确认失败：`pnpm --dir apps/web test src/components/preview/workspace-preview-settings-panel.test.tsx`。
- [x] 实现新增 profile 默认值、选择控件、开关控件和环境变量编辑。
- [x] 保存失败时用 toast 或 error 文案展示 mutation error。
- [x] 重跑 web 相关测试。

### Task 2: agent-dialog 运行态与停止治理

**Files:**
- Modify: `apps/agent-dialog/src/run-profiles/run-profile-process-manager.ts`
- Modify: `apps/agent-dialog/src/routes/run-profile-routes.ts`
- Test: `apps/agent-dialog/tests/run-profiles/run-profile-process-manager.test.ts`

- [x] 写失败测试：HTTP health check 通过前状态为 `starting`，通过后为 `running`。
- [x] 写失败测试：忽略 `SIGTERM` 的进程最终被 `SIGKILL` 停止。
- [x] 写失败测试：manager 内存句柄丢失后，新 manager 仍能根据持久化 PID 停止进程组。
- [x] 运行测试确认失败：`pnpm --dir apps/agent-dialog test tests/run-profiles/run-profile-process-manager.test.ts`。
- [x] 实现健康检查等待、失败记录、停止等待、强杀 fallback、runtime-state 校准和持久化 PID 停止。
- [x] 重跑 agent-dialog 相关测试。

### Task 3: 收口验证

**Files:**
- Modify as needed: Web 与 agent-dialog touched files。

- [x] 运行 `pnpm --dir apps/web typecheck`。
- [x] 运行 `pnpm --dir apps/agent-dialog typecheck`。
- [x] 运行两侧相关测试。
- [x] 重启 agent-dialog 并用遗留 PID 场景手动验证 stop fallback。
- [x] 汇总变更和仍需后续处理的限制。

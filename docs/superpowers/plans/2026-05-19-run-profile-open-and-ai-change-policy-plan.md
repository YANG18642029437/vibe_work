# Run Profile Open And AI Change Policy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让现有 `自动重启` 和 `监听变更` 字段按确认后的轻量语义生效。

**Architecture:** Web 负责进入工作台时的一次性 ensure-start 和 AI run 完成后的路径匹配提示；agent-dialog 继续提供 Run Profile start/stop/runtime-state 与 SSE 事件。事件 reducer 保存 `runId` 与最近完成 run，避免做常驻 watcher 或重型文件快照。

**Tech Stack:** React、TanStack Query、sonner toast、Vitest、agent-dialog SSE event reducer。

---

### Task 1: Run Profile 策略纯函数

**Files:**
- Create: `apps/web/src/components/preview/run-profile-policies.ts`
- Test: `apps/web/src/components/preview/run-profile-policies.test.ts`

- [x] 写失败测试：`profilesToStartOnWorkspaceOpen` 只返回 `autoRestart=true`、`runMode=long_running` 且状态非 `running/starting` 的 profile。
- [x] 写失败测试：`matchProfilesForChangedPaths` 只匹配 `watchChanges=true` 且 changed path 命中 `watchScopes` 或默认 `cwd` 的 profile。
- [x] 运行测试确认失败：`pnpm --dir apps/web test src/components/preview/run-profile-policies.test.ts`。
- [x] 实现两个纯函数和路径标准化。
- [x] 重跑测试确认通过。

### Task 2: Agent Event Reducer 记录 run 归属

**Files:**
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`

- [x] 写失败测试：`file_changed` 后 changed file 带上 `runId`。
- [x] 写失败测试：`turn.completed` 后 state 写入 `lastCompletedRunId`。
- [x] 运行测试确认失败：`pnpm --dir apps/web test src/lib/agent-events/event-reducer.test.ts`。
- [x] 实现 `ChangedFile.runId` 和 `SessionRuntimeState.lastCompletedRunId`。
- [x] 重跑测试确认通过。

### Task 3: 工作台接入策略

**Files:**
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: reuse Task 1/2 tests; page effect 用已有 hook/API 组合。

- [x] 接入进入工作台 ensure-start：session、index、runtimeState 就绪后，对候选 profile 调用 `runProfiles.startProfile`，并用 ref 防重复。
- [x] 接入 AI run 完成后的变更提示：根据 `lastCompletedRunId` 找本轮 changed files，匹配 profile，toast 提示并提供验证 action。
- [x] 验证 action 调用 `startProfile` 并刷新 preview facts。
- [x] 运行 `pnpm --dir apps/web test src/components/preview/run-profile-policies.test.ts src/lib/agent-events/event-reducer.test.ts src/components/preview/workspace-preview-settings-panel.test.tsx src/components/preview/runtime-preview-targets.test.ts`。
- [x] 运行 `pnpm --dir apps/web typecheck` 和 `pnpm --dir apps/web lint`。

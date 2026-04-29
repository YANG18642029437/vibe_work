# pi-agent AgentSession Runtime 重构执行计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

## 目标

按 `pi-mono/packages/coding-agent` 的核心抽象，把 `apps/pi-agent` 从 bootstrap host 形态重构到 `AgentSession + AgentSessionRuntime + sdk` 结构，同时保持 `/v1/planning/build` 对 Java/Web 的兼容性。

## Step 清单

- [x] Step 1：新增 runtime 抽象文件
- [x] Step 2：重构 PlanningService 接线
- [x] Step 3：更新测试覆盖 runtime turn 事件
- [x] Step 4：清理被替代旧模块
- [x] Step 5：更新文档索引与总结
- [ ] Step 6：全链路验证、commit、push

## Step 1：新增 runtime 抽象文件

创建：

1. `apps/pi-agent/src/core/agent-session.ts`
2. `apps/pi-agent/src/core/agent-session-runtime.ts`
3. `apps/pi-agent/src/core/sdk.ts`

要求：

1. `AgentSession` 支持 `startTurn/finishTurn/runtimeMetadata`。
2. `AgentSessionRuntime` 提供 `runPlanning(request, executor)`。
3. `sdk.ts` 提供 `createAgentSessionRuntime(config)` 并封装依赖装配。

## Step 2：重构 PlanningService 接线

修改：

1. `apps/pi-agent/src/planning/planning-service.ts`

要求：

1. `PlanningService` 构造时创建 runtime（通过 sdk）。
2. `buildPlanning` 通过 `runtime.runPlanning(...)` 完成。
3. provider fallback 逻辑保持与现有行为一致。

## Step 3：更新测试覆盖 runtime turn 事件

修改：

1. `apps/pi-agent/src/planning.test.ts`
2. 视情况补充 `apps/pi-agent/src/core/*.test.ts`

断言：

1. `runtime.events` 至少包含：
   - `session_start`
   - `resource_loaded`
   - `tool_registry_ready`
   - `turn_start`
   - `planning_result`
   - `turn_end`
2. session JSONL 兼容结构继续通过。

## Step 4：清理被替代旧模块

删除：

1. `apps/pi-agent/src/core/coding-agent-host.ts`
2. `apps/pi-agent/src/sessions/transcript-store.ts`（无引用）

并确认无残留引用。

## Step 5：更新文档索引与总结

新增：

1. `docs/summaries/2026-04-29-pi-agent-agent-session-runtime-refactor-summary.md`

更新：

1. `README.md`
2. `docs/superpowers/plans/README.md`
3. `docs/summaries/README.md`
4. `docs/handover/2026-04-28-coze-mvp-active-context.md`

## Step 6：全链路验证、commit、push

执行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

完成后：

```bash
git add <changed-files>
git commit -m "refactor: align pi-agent runtime with coding-agent sessions"
git push origin codex/coze-mvp-foundation
```

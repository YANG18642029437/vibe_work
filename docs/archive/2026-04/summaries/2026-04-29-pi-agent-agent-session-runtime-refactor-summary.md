# pi-agent AgentSession Runtime 重构完成总结

日期：2026-04-29

## 背景

用户要求继续按 `pi-mono/packages/coding-agent` 重构 `apps/pi-agent`。上一阶段已完成 bootstrap，本阶段继续引入 runtime 抽象层。

## 本阶段目标

1. 引入 `AgentSession + AgentSessionRuntime + sdk` 三层。
2. 重构 `PlanningService` 调用链。
3. 保持 `/v1/planning/build` 协议兼容。

## 完成内容

1. 新增 runtime 三层模块并对齐 `pi-mono` 抽象：
   - `apps/pi-agent/src/core/agent-session.ts`
   - `apps/pi-agent/src/core/agent-session-runtime.ts`
   - `apps/pi-agent/src/core/sdk.ts`
2. `PlanningService` 已从 `CodingAgentHost` 调用链迁移为 `AgentSessionRuntime.runPlanning(...)`。
3. runtime event 已扩展 turn 生命周期：
   - `turn_start`
   - `turn_end`
4. 清理被替代模块：
   - 删除 `apps/pi-agent/src/core/coding-agent-host.ts`
   - 删除 `apps/pi-agent/src/sessions/transcript-store.ts`
5. `/v1/planning/build` 保持协议兼容并继续输出 `runtime` metadata，Java control-plane 与 Web 侧无需改协议。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：全部通过（pi-agent test/build、control-plane-java test/build、web test/build、git diff --check）。

## 提交记录

- commit：`06c79e6`（`refactor: align pi-agent runtime with coding-agent sessions`）
- 分支：`codex/coze-mvp-foundation`

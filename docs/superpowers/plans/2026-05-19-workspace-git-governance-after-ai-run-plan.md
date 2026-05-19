# Workspace Git Governance After AI Run Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让每次普通 AI run 结束后自动进入 Git 治理流程，避免 AI 忽略 `vibe-work-git-governance` Skill。

**Architecture:** `DialogProcess` 在普通 run 结束后读取 workspace Git status，发现变更则向同一 provider 队列追加一条内部 Git 治理消息。内部消息带 `isGitGovernance` 标记，完成后不再触发治理检查。Web 继续消费现有消息流和版本控制页，不直接执行 Git 写操作。

**Tech Stack:** TypeScript、Vitest、agent-dialog `MessageQueue`、workspace Git status service、SSE AgentEvent。

---

### Task 1: DialogProcess Git 治理排队

**Files:**
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`

- [x] 写失败测试：普通 run 后如果 Git status 有变更，会自动向 provider 发送第二条包含 `$vibe-work-git-governance` 的消息。
- [x] 写失败测试：Git 治理消息完成后不会再次排队 Git 治理。
- [x] 写失败测试：Git status clean 时不会排队 Git 治理。
- [x] 运行测试确认失败：`pnpm --dir apps/agent-dialog test tests/sessions/dialog-process.test.ts --runInBand`。
- [x] 在 `QueuedMessage` 增加 `isGitGovernance?: boolean`。
- [x] 提取 `queueGitGovernanceMessage(reason)`，内部复用 `this.queue.push`、`persistQueueState`、`emitQueueChanged` 和 `providerChain`。
- [x] 在普通 run 完成后调用 `maybeQueueGitGovernanceAfterRun(input)`，跳过 `input.isGitGovernance`。
- [x] `maybeQueueGitGovernanceAfterRun` 先检查 `vibe-work-git-governance` 已安装；未安装时跳过。
- [x] `maybeQueueGitGovernanceAfterRun` 调用 `getWorkspaceGitStatus({ workspacePath })`；当 `git.isRepo && files.length > 0` 时排队治理消息。
- [x] Git 不可用、非 repo 或 status 失败时发 `status` 事件，payload 写入 `gitGovernance: { status: "skipped", reason }`。
- [x] 重跑相关测试确认通过。

### Task 2: 协议和 Skill 文档

**Files:**
- Modify: `docs/protocols/workspace-version-control.md`
- Modify: `skills/vibe-work-git-governance/SKILL.md`
- Modify: `README.md`

- [x] 在协议文档补充“AI run 结束后的强制 Git 治理”。
- [x] 在 Git governance Skill 增加强制触发语义：当系统提示本轮结束后治理时，必须执行标准流程；不要因为用户没有显式说提交而跳过。
- [x] 在 README 设计索引登记新 spec 和 plan。
- [x] 运行 `git diff --check`。

### Task 3: 收口验证

**Files:**
- Verify touched files.

- [x] 运行 `pnpm --dir apps/agent-dialog test tests/sessions/dialog-process.test.ts`。
- [x] 运行 `pnpm --dir apps/agent-dialog typecheck`。
- [x] 运行 `git diff --check`。
- [x] 汇总本次改动、验证结果和剩余限制。

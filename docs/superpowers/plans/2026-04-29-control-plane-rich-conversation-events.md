# Java control-plane 富对话事件产出 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or equivalent TDD flow. Track each checkbox while implementing.

**Goal:** 让 Java control-plane 在 AI 规划链路真实产出 `assistant_thought`、`command_suggestion`、`code_reference` 等语义化对话事件，使项目工作台更接近 Coze 式连续对话编程体验。

**Architecture:** 不改数据库和 API 返回体；复用 `vw_task_conversations.kind` 字符串字段；前端扩展 kind 类型和映射层，兼容旧消息。

**Tech Stack:** Java 21 + Spring Boot + MyBatis-Plus + React + TypeScript + Vitest。

---

### Task 1: Add Failing Assertions

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`
- Modify: `apps/web/src/App.test.tsx`

- [x] Java 测试断言 `assistant_thought`、`planning_result`、`command_suggestion`、`code_reference` 被写入。
- [x] Web 测试 mock 新增这些 kind，并断言 UI 可见。
- [x] 运行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

预期：先失败。

### Task 2: Extend Frontend Conversation Kind Mapping

**Files:**

- Modify: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/lib/workbench/conversation-events.ts`

- [x] 扩展 `TaskConversationMessage.kind` 联合类型。
- [x] `eventTypeFromMessage` 优先识别语义化 kind。
- [x] metadata 解析覆盖语义化事件。
- [x] 保持旧 `prompt/plan/command/result` 兼容。

### Task 3: Emit Rich Planning Events in Java

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`

- [x] 新增 `appendPlanningConversationEvents(...)`。
- [x] 替换 `ai-chat`、`ai-run`、`ai-plan` 中分散的 prompt/plan append。
- [x] 写入 `assistant_thought`、`planning_result`、`command_suggestion`。
- [x] 从 command 保守推断 `code_reference`。

### Task 4: Verification and Documentation

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-control-plane-rich-conversation-events-summary.md`

- [x] 运行前端测试与构建：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

- [x] 运行 Java 测试与构建：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

- [x] 运行 diff 检查：

```bash
git diff --check
```

- [x] 更新 README、plans/summaries 索引、handover。
- [x] 提交并推送：

```bash
git add -A
git commit -m "feat: emit rich planning conversation events"
git push origin codex/coze-mvp-foundation
```

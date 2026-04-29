# 项目对话事件流展示 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or equivalent TDD flow. Track each checkbox while implementing.

**Goal:** 将现有 task conversation 从原始 `role/kind/content` 平铺展示升级为项目工作台里的结构化对话事件流，让用户更接近 Coze 式“对话中规划、执行、验证”的体验。

**Architecture:** 不改 Java API 与数据库。前端新增 `conversation-events` 映射层，将 `TaskConversationMessage` 转换为 `ConversationEvent`；新增 `ConversationEventCard` 展示事件；`ProjectConversationPanel` 只负责组合，不承载映射细节。

**Tech Stack:** React + Vite + TypeScript + shadcn/ui + lucide-react + Vitest。

---

### Task 1: Write Failing Web Assertions

**Files:**

- Modify: `apps/web/src/App.test.tsx`

- [x] 在已有 `creates a follow-up task and runs AI on the selected task` 用例中追加断言：
  - `planning_result`
  - `runtime_command`
  - `runtime_output`
- [x] 在已有 `sends project-level AI chat and selects the generated task` 用例中追加断言：
  - `user_message`
  - `runtime_output`
- [x] 运行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

预期：失败，因为 UI 尚未显示这些事件类型。

### Task 2: Add Conversation Event Mapping

**Files:**

- Modify: `apps/web/src/types/workbench.ts`
- Create: `apps/web/src/lib/workbench/conversation-events.ts`

- [x] 新增 `ConversationEventType` 与 `ConversationEvent` 类型。
- [x] 实现 `toConversationEvent` / `toConversationEvents`。
- [x] 对现有 kind 做映射：
  - `prompt -> user_message`
  - `plan -> planning_result`
  - `command -> runtime_command`
  - `result -> runtime_output`
- [x] `result` 内容包含测试关键词时映射为 `test_result`。
- [x] `plan` 内容解析 `strategy` / `command` metadata。

### Task 3: Add Event Card Component

**Files:**

- Create: `apps/web/src/components/workbench/conversation-event-card.tsx`
- Modify: `apps/web/src/components/workbench/project-conversation-panel.tsx`

- [x] 新增 `ConversationEventCard`。
- [x] 使用 lucide 图标表达事件类型。
- [x] 展示事件类型、标题、说明、metadata 和原始内容。
- [x] `ProjectConversationPanel` 中调用 `toConversationEvents(conversationMessages)` 并渲染卡片。
- [x] 保持底部项目级发送与 task 高级操作不变。

### Task 4: Verification and Docs

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-project-conversation-event-stream-summary.md`

- [x] 运行前端测试：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

- [x] 运行前端构建：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

- [x] 运行 Java 回归：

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
git commit -m "feat: render project conversation events"
git push origin codex/coze-mvp-foundation
```

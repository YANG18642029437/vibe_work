# 项目对话事件驱动运行面板联动 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or equivalent TDD flow. Track each checkbox while implementing.

**Goal:** 让项目对话事件流驱动右侧运行面板自动联动，减少“看到事件后还要手动找结果”的交互断层。

**Architecture:** 保持后端与接口不变，仅在前端增加事件到运行面板 tab 的联动建议，并将运行面板 tab 状态提升到页面级统一管理。

**Tech Stack:** React + Vite + TypeScript + Vitest + shadcn/ui。

---

### Task 1: Add Failing Assertions for Runtime Tab Linkage

**Files:**

- Modify: `apps/web/src/App.test.tsx`

- [x] 增加断言：AI 执行后，`输出` tab 自动选中（`aria-selected="true"`）。
- [x] 增加部署对话消息样例（`kind=result` + deployment 关键词）并断言 `部署` tab 自动选中。
- [x] 运行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

预期：先失败（当前逻辑未联动）。

### Task 2: Extend Event Mapping and Tab Suggestion

**Files:**

- Modify: `apps/web/src/lib/workbench/conversation-events.ts`
- Modify: `apps/web/src/types/workbench.ts`

- [x] 新增 `RuntimePanelTab` 类型。
- [x] 在 `result` 识别中增加 `deployment_event` 映射。
- [x] 新增 `suggestRuntimePanelTabByMessages(messages)`：
  - 最新事件 `runtime_output` / `test_result` -> `output`
  - 最新事件 `deployment_event` -> `deploy`
  - 其他 -> `null`

### Task 3: Lift Runtime Tab State to Page Level

**Files:**

- Modify: `apps/web/src/hooks/use-workbench-page.ts`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/components/workbench/project-runtime-panel.tsx`

- [x] 在 `useWorkbenchPage` 新增 `runtimePanelTab` 状态和 setter。
- [x] `ProjectRuntimePanel` 改为受控组件，不再使用内部 `useState`。
- [x] 在执行、预览、部署流程和对话刷新后，根据建议 tab 更新 `runtimePanelTab`。
- [x] 透传 `runtimePanelTab` 与 `setRuntimePanelTab` 到运行面板组件。

### Task 4: Verification and Documentation

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-runtime-panel-event-linkage-summary.md`

- [x] 运行前端测试：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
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

- [x] 更新 README、plans/summaries 索引与 handover。
- [ ] 提交并推送：

```bash
git add -A
git commit -m "feat: link runtime panel tabs with conversation events"
git push origin codex/coze-mvp-foundation
```

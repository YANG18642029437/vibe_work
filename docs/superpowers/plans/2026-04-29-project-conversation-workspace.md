# Project Conversation Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 将 `apps/web` 从任务式堆叠页面重构为 Coze 式项目内对话工作台。

**Architecture:** 保留现有 `useWorkbenchPage` 状态机和后端 API，只调整前端布局与组件边界。新增项目侧边栏任务流水组件，并把工作台拆成对话、文件、运行结果三块。

**Tech Stack:** React 19、Vite、TypeScript、shadcn/radix-nova、lucide-react、Vitest、Testing Library。

---

## File Structure

- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
  - 负责页面级布局，把项目侧边栏和项目工作台主区域分开。
- Create: `apps/web/src/components/workbench/project-task-rail.tsx`
  - 负责后台任务流水与后续 task 创建。
- Create: `apps/web/src/components/workbench/project-conversation-panel.tsx`
  - 负责项目对话、AI 输入、规划和执行入口。
- Create: `apps/web/src/components/workbench/project-file-explorer.tsx`
  - 负责工作区文件列表和文件内容。
- Create: `apps/web/src/components/workbench/project-runtime-panel.tsx`
  - 负责预览、部署、输出和日志 tabs。
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
  - 收敛为组合组件，只分发 props 到三个子组件。
- Create: `apps/web/src/components/ui/tabs.tsx`
  - 通过 shadcn CLI 添加。
- Modify: `apps/web/src/App.test.tsx`
  - 增加结构与交互回归测试。
- Modify: `README.md`
  - 登记新设计、计划和总结。
- Modify: `docs/superpowers/plans/README.md`
  - 登记本计划。
- Modify: `docs/summaries/README.md`
  - 结束时登记总结。
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
  - 结束时记录进展和验证命令。

## Tasks

### Task 1: Failing UI Structure Test

**Files:**
- Modify: `apps/web/src/App.test.tsx`

- [x] **Step 1: Add failing structure expectation**

在 `creates a follow-up task and runs AI on the selected task` 用例首次加载项目后，增加这些断言：

```ts
expect(screen.getByRole("region", { name: "项目对话" })).toBeTruthy();
expect(screen.getByRole("region", { name: "工作区文件" })).toBeTruthy();
expect(screen.getByRole("region", { name: "运行面板" })).toBeTruthy();
expect(screen.getByText("后台任务流水")).toBeTruthy();
```

- [x] **Step 2: Run test and verify RED**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

Expected: fail because the new regions and `后台任务流水` do not exist yet.

### Task 2: Add shadcn Tabs

**Files:**
- Create: `apps/web/src/components/ui/tabs.tsx`

- [x] **Step 1: Install tabs component**

```bash
cd apps/web && pnpm exec shadcn add tabs
```

- [x] **Step 2: Inspect generated component**

```bash
sed -n '1,220p' apps/web/src/components/ui/tabs.tsx
```

Expected: exports `Tabs`、`TabsList`、`TabsTrigger`、`TabsContent` and uses radix-compatible shadcn composition.

### Task 3: Split Task Rail

**Files:**
- Create: `apps/web/src/components/workbench/project-task-rail.tsx`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`

- [x] **Step 1: Create `ProjectTaskRail`**

Move task list and follow-up task form out of `ProjectWorkbenchPanel`. The component props must include task selection and task creation callbacks.

- [x] **Step 2: Render rail in `WorkbenchPage` sidebar**

Place `ProjectTaskRail` below `ProjectCreatePanel` inside a single left sidebar column.

- [x] **Step 3: Remove task creation/list rendering from `ProjectWorkbenchPanel`**

`ProjectWorkbenchPanel` should no longer render the task card directly.

- [x] **Step 4: Run focused test**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

Expected: structure assertions still fail until the workspace panels are created, but task creation tests continue to reach the follow-up task form.

### Task 4: Split Conversation, Files, Runtime Panels

**Files:**
- Create: `apps/web/src/components/workbench/project-conversation-panel.tsx`
- Create: `apps/web/src/components/workbench/project-file-explorer.tsx`
- Create: `apps/web/src/components/workbench/project-runtime-panel.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`

- [x] **Step 1: Create `ProjectConversationPanel`**

Move project header, AI conversation, AI input, command input, planning display and action buttons into this component. Add `aria-label="项目对话"` on the root section.

- [x] **Step 2: Create `ProjectFileExplorer`**

Move file list and file content rendering into this component. Add `aria-label="工作区文件"` on the root section.

- [x] **Step 3: Create `ProjectRuntimePanel`**

Move preview, deployment, stdout/stderr and logs rendering into this component. Use shadcn `Tabs` with triggers `预览`、`部署`、`输出`、`日志` and add `aria-label="运行面板"` on the root section.

- [x] **Step 4: Recompose `ProjectWorkbenchPanel`**

Render a responsive grid:

```tsx
<section className="grid min-h-0 gap-4 xl:grid-cols-[420px_320px_minmax(0,1fr)]" aria-label="项目工作台">
  <ProjectConversationPanel ... />
  <ProjectFileExplorer ... />
  <ProjectRuntimePanel ... />
</section>
```

- [x] **Step 5: Run focused test and verify GREEN**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

Expected: App tests pass.

### Task 5: Full Verification And Docs

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-project-conversation-workspace-summary.md`

- [x] **Step 1: Run full frontend verification**

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
```

- [x] **Step 2: Run Browser Use page smoke if dev server is available**

Start the web dev server with:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web dev -- --host 127.0.0.1
```

Then verify in browser that the page renders the sidebar, project conversation, workspace files and runtime panel without obvious overlap.

- [x] **Step 3: Write summary**

Create `docs/summaries/2026-04-29-project-conversation-workspace-summary.md` with completed files, verification commands, result and remaining gaps.

- [x] **Step 4: Commit and push**

```bash
git add README.md docs/superpowers/specs/2026-04-29-project-conversation-workspace-design.md docs/superpowers/plans/2026-04-29-project-conversation-workspace.md docs/superpowers/plans/README.md docs/summaries/README.md docs/summaries/2026-04-29-project-conversation-workspace-summary.md docs/handover/2026-04-28-coze-mvp-active-context.md apps/web
git commit -m "feat: restructure web workspace around conversation"
git push origin codex/coze-mvp-foundation
```

## Self-Review

- Spec coverage: plan covers layout, component split, shadcn tabs, test, docs and push.
- Placeholder scan: no incomplete placeholders.
- Type consistency: component names match the design document.

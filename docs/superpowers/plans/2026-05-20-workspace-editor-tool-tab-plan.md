# Workspace Editor Tool Tab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 点击新标签页里的“编辑器”后打开一个独立编辑器提示 tab，引导用户点击左侧文件列表进行预览和修改。

**Architecture:** 复用现有右侧 RuntimePreviewPanel tab 体系。新增 `EDITOR_TAB`、ProjectWorkspacePage 的 `editorTabOpen` 状态和 RuntimePreviewPanel 的 editor slot，不改文件读取和保存链路。

**Tech Stack:** React、Vitest、Testing Library、TypeScript。

---

### Task 1: 编辑器 Tab

**Files:**
- Modify: `apps/web/src/components/preview/runtime-preview-tabs.ts`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.test.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

- [x] 写失败测试：`RuntimePreviewPanel` 在 `editorOpen=true`、`activeTab=EDITOR_TAB` 时展示“编辑器”和“点击左侧文件列表中的文件进行预览和修改”。
- [x] 新增 `EDITOR_TAB` 常量。
- [x] RuntimePreviewPanel 增加 editor props、tab 标签和空态内容。
- [x] ProjectWorkspacePage 在 `openTool("editor")` 时打开 editor tab，并在 active tab 映射中接入。
- [x] 运行 `pnpm --dir apps/web test src/components/preview/runtime-preview-panel.test.tsx`。
- [x] 运行 `pnpm --dir apps/web typecheck`。
- [x] 运行 `pnpm --dir apps/web lint`。
- [x] 运行 `git diff --check`。

### Task 2: 编辑器临时标签

**Files:**
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Modify: `docs/superpowers/specs/2026-05-20-workspace-editor-tool-tab-design.md`

- [x] 在打开文件、切换预览、新标签页和其它工具 tab 时关闭 `editorTabOpen`。
- [x] 运行 `pnpm --dir apps/web test src/components/preview/runtime-preview-panel.test.tsx`。
- [x] 运行 `pnpm --dir apps/web typecheck`。
- [x] 运行 `pnpm --dir apps/web lint`。
- [x] 运行 `git diff --check`。

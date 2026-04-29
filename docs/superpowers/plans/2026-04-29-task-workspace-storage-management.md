# Task 工作空间存储管理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or equivalent TDD flow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 补齐 workspace 管理的最小可用闭环：在项目工作台支持文件编辑保存与新建文件，并通过 task 维度 API 写入 sandbox 工作区。

**Architecture:** Java control-plane 增加 `/tasks/{id}/files/write` 作为 task 主链路写入入口；web 侧在文件面板加入编辑与新建入口，调用 task 写入 API 后刷新文件与对话事件流。

**Tech Stack:** Spring Boot + MyBatis + React + Vite + shadcn/ui + Vitest。

---

### Task 1: 后端新增 task 文件写入 API

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`

- [x] 新增 `POST /tasks/{id}/files/write`。
- [x] 校验 `path` 与 `content` 参数。
- [x] 通过 `taskExecutionBiz.resolveTaskWithSandbox` 绑定 sandbox。
- [x] 调 runtime `/files/write` 并返回 `task/sandbox/file`。
- [x] 追加写入相关 conversation 事件。

### Task 2: Java 测试覆盖

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`

- [x] 新增 `writeTaskFile` 用例，断言 runtime 调用与事件写入。

### Task 3: Web API 客户端扩展

**Files:**

- Modify: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/lib/workbench/api.ts`
- Modify: `apps/web/src/api.test.ts`

- [x] 新增 `TaskFileWriteResult` 类型。
- [x] 新增 `writeTaskFile(taskId, path, content)`。
- [x] 新增 API 单测断言 URL、方法和 body。

### Task 4: 前端文件面板升级为可编辑

**Files:**

- Modify: `apps/web/src/hooks/use-workbench-page.ts`
- Modify: `apps/web/src/components/workbench/project-file-explorer.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Modify: `apps/web/src/App.test.tsx`

- [x] 在 hook 增加 `saveWorkspaceFile`。
- [x] 在文件面板加入 `Textarea` + `保存`。
- [x] 新增“新建文件路径 + 创建”入口。
- [x] 保存后刷新文件列表、当前文件内容与 conversations。
- [x] 更新 App 测试覆盖保存与新建路径写入。

### Task 5: 回归、文档、提交推送

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-task-workspace-storage-management-summary.md`

- [x] 运行：
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
  - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
  - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
  - `git diff --check`
- [x] 更新总结、handover 与索引。
- [ ] 提交并推送：
  - `git add -A`
  - `git commit -m "feat: add task workspace storage management"`
  - `git push origin codex/coze-mvp-foundation`

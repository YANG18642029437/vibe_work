# Task 文件读取事件同步 Implementation Plan

> **For agentic workers:** 先跑测试再改实现，保持最小闭环；每步完成后更新勾选。

**Goal:** 让 `file_read_event` 从前端静态类型升级为后端真实产出并在项目对话中即时回显。

**Architecture:** 不改 DB，不改现有 API 返回体；在 `files/read` 成功路径追加 conversation 事件，前端读取文件后主动刷新 conversations。

**Tech Stack:** Java 21 + Spring Boot + React + TypeScript + Vitest。

---

### Task 1: Add/Update Tests First

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`

- [x] 新增 `readTaskFile` 相关测试，断言会写入 `file_read_event`。
- [x] 运行：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

### Task 2: Implement Backend File Read Event

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`

- [x] 在 `readTaskFile` 成功读取后追加 `file_read_event`。
- [x] 事件内容包含 `path` 与 `source` 字段。
- [x] 保持错误路径行为不变（读取失败不写事件）。

### Task 3: Sync Frontend Conversation Refresh

**Files:**

- Modify: `apps/web/src/hooks/use-workbench-page.ts`

- [x] `openWorkspaceFile` 成功后主动刷新 task conversations。
- [x] 保持现有文件内容展示逻辑不变。

### Task 4: Verification and Documentation

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-task-file-read-event-sync-summary.md`

- [x] 运行前端测试与构建：

```bash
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

- [x] 更新 README / plans / summaries / handover。
- [x] 提交并推送：

```bash
git add -A
git commit -m "feat: emit file read conversation events"
git push origin codex/coze-mvp-foundation
```

# 项目级 AI 对话入口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增 Java project-level AI chat API 与前端“发送”入口，让用户在项目工作台直接输入自然语言需求并驱动后台 task 创建、规划、执行和结果刷新。

**Architecture:** Java control-plane 新增 `POST /projects/:projectId/ai-chat`，内部仍用 task 作为执行账本。历史 TypeScript `apps/control-plane` 已按用户要求删除，不再承接新功能；前端新增 API wrapper 与 hook action，把项目对话输入接到 Java API 语义。

**Tech Stack:** Spring Boot + Java 21、React + Vite + shadcn/ui、Vitest、JUnit 5/Mockito、pnpm、Maven。

---

### Task 1: Java Control-Plane Project AI Chat API

**Files:**

- Create: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/dto/ProjectAiChatRequest.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`
- Create: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`

- [ ] **Step 1: Write failing Java controller tests**

Create direct controller tests with Mockito for:

```java
@Test
void projectAiChatRunCreatesTaskAndExecutesPlanningCommand()
```

Assert:

- `projectTaskService.createTask(...)` is called.
- `taskConversationService.append(...)` writes prompt and plan.
- `taskExecutionBiz.executeTaskCommand(...)` is called with `assistant`.
- response contains `mode=run`, `planning`, `execution`, `tasks`.

Also add:

```java
@Test
void projectAiChatPlanDoesNotExecuteCommand()
```

Assert `taskExecutionBiz` is not invoked.

- [ ] **Step 2: Run Java tests and confirm RED**

Run:

```bash
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
```

Expected: compile/test failure because DTO and controller method are missing.

- [ ] **Step 3: Implement Java DTO and controller route**

Add `ProjectAiChatRequest` and `@PostMapping("/projects/{id}/ai-chat")`. Keep helper methods private in controller; no SQL change required.

- [ ] **Step 4: Run Java tests and confirm GREEN**

Run:

```bash
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
```

Expected: Java module tests pass.

### Task 2: Web API, Hook, and Conversation Button

**Files:**

- Modify: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/lib/workbench/api.ts`
- Modify: `apps/web/src/hooks/use-workbench-page.ts`
- Modify: `apps/web/src/components/workbench/project-conversation-panel.tsx`
- Modify: `apps/web/src/components/workbench/project-workbench-panel.tsx`
- Modify: `apps/web/src/pages/WorkbenchPage.tsx`
- Modify: `apps/web/src/App.test.tsx`

- [ ] **Step 1: Write failing web test**

Add a test that loads one project, enters text in `AI 输入`, clicks `发送`, expects:

- fetch called with `/api/projects/project_web/ai-chat`
- new task title appears in `后台任务流水`
- `当前任务：AI 对话：补全登录页`
- conversation/result/file/log content visible

- [ ] **Step 2: Run web focused test and confirm RED**

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

Expected: fails because `发送` does not call project-level API.

- [ ] **Step 3: Implement web API and hook action**

Add `runProjectAiChat(...)`, `ProjectAiChatResult`, and `sendProjectMessageWithAi`. On success, update tasks, selected task, planning, command, execution, logs, files, and conversations.

- [ ] **Step 4: Add conversation panel send button**

Wire a primary `发送` button to project-level chat. Existing task-level buttons remain available as advanced actions.

- [ ] **Step 5: Run web focused test and confirm GREEN**

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
```

Expected: web App tests pass.

### Task 3: Remove Legacy TypeScript Control-Plane

**Files:**

- Delete: `apps/control-plane/**`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `README.md`
- Modify: `AGENTS.md`

- [ ] **Step 1: Delete old package**

Delete `apps/control-plane` entirely. The Java backend remains under `apps/control-plane-java`.

- [ ] **Step 2: Update scripts and docs**

Remove root scripts that reference `@vibe-work/control-plane`. Add/keep Java backend scripts:

```json
"test:control-plane-java": "bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'",
"build:control-plane-java": "bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'",
"start:control-plane-java": "bash ./scripts/start-control-plane-java.sh"
```

- [ ] **Step 3: Refresh pnpm lockfile**

Run:

```bash
pnpm install --lockfile-only
```

Expected: `pnpm-lock.yaml` no longer has an `apps/control-plane` importer.

### Task 4: Verification, Docs, Commit

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-project-ai-chat-entry-summary.md`
- Create: `docs/summaries/2026-04-29-remove-ts-control-plane-summary.md`

- [ ] **Step 1: Run full verification**

Run:

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
git diff --check
```

- [ ] **Step 2: Update docs and indexes**

Record completed behavior, deletion of old TS control-plane, verification commands, and known next steps.

- [ ] **Step 3: Commit and push**

Run:

```bash
git add README.md AGENTS.md package.json pnpm-lock.yaml apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/dto/ProjectAiChatRequest.java apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java apps/web/src/types/workbench.ts apps/web/src/lib/workbench/api.ts apps/web/src/hooks/use-workbench-page.ts apps/web/src/components/workbench/project-conversation-panel.tsx apps/web/src/components/workbench/project-workbench-panel.tsx apps/web/src/pages/WorkbenchPage.tsx apps/web/src/App.test.tsx docs/superpowers/specs/2026-04-29-project-ai-chat-entry-design.md docs/superpowers/plans/2026-04-29-project-ai-chat-entry.md docs/superpowers/plans/README.md docs/summaries/2026-04-29-project-ai-chat-entry-summary.md docs/summaries/2026-04-29-remove-ts-control-plane-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git add -u apps/control-plane
git commit -m "feat: add project ai chat entry"
git push origin codex/coze-mvp-foundation
```

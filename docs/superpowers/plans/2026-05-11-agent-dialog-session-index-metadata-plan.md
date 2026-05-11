# Agent Dialog Session Index / Metadata Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a lightweight project-level session index so current and historical `agent-dialog` sessions survive browser refreshes, `agent-dialog` restarts, and sandbox recreation when `<stateRoot>` is persistent.

**Architecture:** control-plane keeps owning project and sandbox lifecycle, but it no longer discards the saved `agentDialogSessionId` during sandbox recreation. `agent-dialog` owns `<stateRoot>/session-metadata.json`, updates it when sessions are created, restored, seen, or renamed, and exposes browser APIs for Web to list and update session metadata.

**Tech Stack:** Java 21, Spring Boot, MyBatis Plus, TypeScript, Fastify 5, Zod, Vitest, React 19, TanStack Query, React Testing Library.

---

## File Structure

Create:

- `apps/agent-dialog/src/sessions/session-metadata-store.ts`：读取、写入、修复和查询 `<stateRoot>/session-metadata.json`。
- `apps/agent-dialog/tests/sessions/session-metadata-store.test.ts`：metadata upsert、排序、归档、损坏文件恢复测试。
- `apps/web/src/components/chat/session-history-panel.tsx`：最近会话入口，展示 title、lastSeenAt、starred、archived。
- `apps/web/src/components/chat/session-history-panel.test.tsx`：最近会话渲染、收藏、归档、标题修改测试。

Modify:

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`：sandbox 重建时仍传旧 `agentDialogSessionId`。
- `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`：覆盖 recreated sandbox 仍 restore 旧 session id。
- `apps/agent-dialog/src/sessions/runtime-state-store.ts`：初始化 metadata 文件，更新 transcript summary。
- `apps/agent-dialog/src/sessions/session-supervisor.ts`：create / restore 时 upsert metadata。
- `apps/agent-dialog/src/sessions/dialog-process.ts`：消息和 provider 事件更新 summary、lastSeenAt。
- `apps/agent-dialog/src/routes/session-routes.ts`：新增 session metadata list/read/patch route。
- `apps/agent-dialog/tests/session-routes.test.ts`：覆盖 metadata API。
- `apps/web/src/lib/api/agent-dialog-client.ts`：新增 session metadata 类型和 API client。
- `apps/web/src/hooks/use-project-workspace-session.ts`：加载 session history query。
- `apps/web/src/hooks/use-agent-session-stream.ts`：支持按选中历史 session 预加载 transcript。
- `apps/web/src/pages/project-workspace-page.tsx`：接入最近会话入口。
- `README.md`、`docs/protocols/README.md`、`docs/runbooks/README.md`、`docs/.ai/doc-index.yaml`：登记新文档。

---

### Task 1: Keep Requested Session During Sandbox Recreation

**Files:**
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Modify: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

- [x] **Step 1: Write the failing test**

Add a test case that creates a project session, marks its sandbox binding as not ready or expired, then calls create session again and asserts the downstream `CreateAgentDialogSessionRequest` still contains the previously saved `agentDialogSessionId` and `restorePolicy=restore_or_create`.

- [x] **Step 2: Run test to verify it fails**

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am -Dtest=ProjectControllerTest -Dsurefire.failIfNoSpecifiedTests=false test
```

Expected: FAIL because `ProjectServiceImpl` currently uses `sandboxRecreated ? null : session.getAgentDialogSessionId()`.

- [x] **Step 3: Implement the minimal fix**

Change the requested session selection to:

```java
String requestedSessionId = session.getAgentDialogSessionId();
String restorePolicy = requestedSessionId == null ? "create" : "restore_or_create";
```

Keep the fallback behavior in `agent-dialog`: if the old state cannot be restored, it may create a new runtime session and return the new id.

- [x] **Step 4: Run test to verify it passes**

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am -Dtest=ProjectControllerTest -Dsurefire.failIfNoSpecifiedTests=false test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java
git commit -m "fix: restore agent dialog session after sandbox recreation"
```

### Task 2: Agent Dialog Metadata Store

**Files:**
- Create: `apps/agent-dialog/src/sessions/session-metadata-store.ts`
- Create: `apps/agent-dialog/tests/sessions/session-metadata-store.test.ts`
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`

- [ ] **Step 1: Write failing metadata store tests**

Cover these behaviors:

1. creates `session-metadata.json` when missing.
2. upserts one session by `agentDialogSessionId`.
3. sorts sessions by `starred` then `lastSeenAt` descending.
4. excludes archived sessions unless `includeArchived=true`.
5. moves corrupt JSON to `session-metadata.json.corrupt.<timestamp>` and returns an empty index.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/session-metadata-store.test.ts
```

Expected: FAIL because `session-metadata-store.ts` does not exist.

- [ ] **Step 3: Implement metadata store**

Implement:

```ts
export interface SessionMetadataRecord {
  agentSessionId: string;
  agentDialogSessionId: string;
  externalSessionId: string | null;
  provider: string;
  runnerMode: string;
  title: string;
  titleSource: "first_user_message" | "manual" | "fallback";
  starred: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
  summary: {
    messageCount: number;
    lastMessageAt?: string;
    lastUserMessage?: string;
    lastAssistantMessage?: string;
  };
}
```

Use atomic write via temp file + rename. Reuse existing timestamp style from `RuntimeStateStore`.

- [ ] **Step 4: Initialize metadata file**

Update `RuntimeStateStore.initialize()` so missing metadata is initialized without overwriting existing history.

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/session-metadata-store.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/sessions/session-metadata-store.ts apps/agent-dialog/src/sessions/runtime-state-store.ts apps/agent-dialog/tests/sessions/session-metadata-store.test.ts
git commit -m "feat: persist session metadata index"
```

### Task 3: Metadata Updates From Session Runtime

**Files:**
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Write failing runtime tests**

Add tests for:

1. `createSession` writes a metadata record.
2. `restore_or_create` keeps the same metadata record.
3. sending user and assistant messages updates `summary.messageCount`, `lastUserMessage`, `lastAssistantMessage`, and `lastSeenAt`.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts tests/session-routes.test.ts
```

Expected: FAIL because runtime does not update metadata yet.

- [ ] **Step 3: Upsert metadata on create and restore**

In `SessionSupervisor.createSession()` and `restoreSession()`, instantiate `SessionMetadataStore` with `stateRoot` and upsert the current session. Fallback title should be `新会话 YYYY-MM-DD HH:mm`.

- [ ] **Step 4: Update summary on message events**

In `DialogProcess`, when recording user input or assistant text events, call metadata store update with a trimmed 120-character summary.

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts tests/session-routes.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/sessions/session-supervisor.ts apps/agent-dialog/src/sessions/dialog-process.ts apps/agent-dialog/tests/sessions/dialog-process.test.ts apps/agent-dialog/tests/session-routes.test.ts
git commit -m "feat: update session metadata from runtime"
```

### Task 4: Metadata Browser API

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Write failing route tests**

Add tests for:

1. `GET /v1/sessions?projectId=project_1` returns recent non-archived sessions.
2. `GET /v1/sessions/:sessionId/metadata` returns one record.
3. `PATCH /v1/sessions/:sessionId/metadata` updates title/starred/archived.
4. empty title returns `400 INVALID_SESSION_METADATA`.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: FAIL because routes do not exist.

- [ ] **Step 3: Implement routes with Zod validation**

Add schemas for list query and patch body. Limit `limit` to `1..100`. Do not allow clients to pass `stateRoot`.

- [ ] **Step 4: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/agent-dialog/src/routes/session-routes.ts apps/agent-dialog/tests/session-routes.test.ts
git commit -m "feat: expose session metadata routes"
```

### Task 5: Web Session History UI

**Files:**
- Create: `apps/web/src/components/chat/session-history-panel.tsx`
- Create: `apps/web/src/components/chat/session-history-panel.test.tsx`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

- [ ] **Step 1: Write failing Web tests**

Cover:

1. session history renders title, provider, runnerMode and lastSeenAt.
2. starred sessions show before normal sessions.
3. archive action hides a session after refetch.
4. rename action sends `PATCH /metadata`.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/web test src/components/chat/session-history-panel.test.tsx src/pages/project-workspace-page.test.tsx
```

Expected: FAIL because component and client methods do not exist.

- [ ] **Step 3: Add API client methods**

Add `listSessionMetadata`, `getSessionMetadata`, and `updateSessionMetadata` to `agent-dialog-client.ts`, using the same token handling style as transcript and workspace APIs.

- [ ] **Step 4: Add session history panel**

Use compact controls: title row, provider/runnerMode metadata, star icon button, archive icon button, and rename input in a small popover or inline edit state. Do not add a landing-style explanation panel.

- [ ] **Step 5: Wire page query**

`useProjectWorkspaceSession` should expose `sessionHistoryQuery`; `ProjectWorkspacePage` should render the panel near the chat header or workspace side rail without taking over the main workflow.

- [ ] **Step 6: Run tests to verify they pass**

```bash
pnpm --dir apps/web test src/components/chat/session-history-panel.test.tsx src/pages/project-workspace-page.test.tsx
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/components/chat/session-history-panel.tsx apps/web/src/components/chat/session-history-panel.test.tsx apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/hooks/use-project-workspace-session.ts apps/web/src/pages/project-workspace-page.tsx
git commit -m "feat: show session history metadata"
```

### Task 6: Docs And Smoke

**Files:**
- Modify: `docs/protocols/session-metadata.md`
- Modify: `docs/runbooks/session-metadata-smoke.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`
- Modify: `docs/.ai/doc-index.yaml`

- [ ] **Step 1: Update protocol status**

Change `docs/protocols/session-metadata.md` from `设计中，待实现` to `当前事实` only after Tasks 1-5 pass.

- [ ] **Step 2: Update runbook status**

Change `docs/runbooks/session-metadata-smoke.md` from `待实现后启用` to `当前可执行`.

- [ ] **Step 3: Run full verification**

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
git diff --check
```

Expected: all commands pass.

- [ ] **Step 4: Commit**

```bash
git add docs/protocols/session-metadata.md docs/runbooks/session-metadata-smoke.md docs/protocols/README.md docs/runbooks/README.md README.md docs/.ai/doc-index.yaml
git commit -m "docs: document session metadata smoke"
```

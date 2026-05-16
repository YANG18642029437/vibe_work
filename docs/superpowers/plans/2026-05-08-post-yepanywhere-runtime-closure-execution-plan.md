# Post-yepanywhere Runtime Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 yepanywhere 硬切后的工作台补齐为可用闭环：先完成运行稳定性和核心功能（文件、transcript/restore、approval），再补 preview，最后后置 runtime token。

**Architecture:** `control-plane` 继续只管理项目、sandbox、session、preview descriptor 和 runtime token；workspace 文件读取改由 sandbox 内 `agent-dialog` 提供，与消息、SSE、approval、transcript 共用 runtime API。Web 通过 control-plane 获取 session/baseUrl/token 后，直连 agent-dialog 完成文件、消息和会话运行期操作。

**Tech Stack:** Java 21 + Spring Boot + OpenSandbox JVM SDK, TypeScript + Fastify + Vitest, React + Vite + shadcn/ui + TanStack Query.

---

## Scope

本计划只创建两份长期文档：本计划和对应设计文档。验收点嵌入各任务，不新增独立验收清单或 handover 文档。

执行优先级补充：

1. 先解决当前阻塞联调的稳定性问题（SSE 反复重连、消息提交失败、会话异常中断）。
2. 保持单项目单 session、单项目单浏览器接管为强约束，每个阶段都要回归验证。
3. `runtime token` 作为后置增强，不阻塞功能闭环。

## Yepanywhere Reuse Policy

每个任务实现前必须先查找 yepanywhere 的对应 server/client 模块，优先复用其事件语义、状态命名、模块拆分和实现结构。若 yepanywhere 的实现可以直接迁移，并且满足许可证与本项目边界，则可以直接使用其代码片段；若不能直接迁移，也要保持语义对齐，并在实现说明或代码注释中写清本项目做了哪些裁剪。

参考优先级：

1. `agent-dialog` session/process/subscription/transcript/approval/provider 能力优先参照 yepanywhere server。
2. Web message input、transcript merge、approval UI、文件面板交互优先参照 yepanywhere client。
3. `control-plane` 的 Java/OpenSandbox 生命周期和 preview descriptor 保持本项目实现，只吸收 yepanywhere 的运行期语义，不引入 yepanywhere 的 remote relay、移动端推送、多租户账号体系。

## File Map

### Agent-dialog

- Create: `apps/agent-dialog/src/workspace/workspace-path.ts`
- Create: `apps/agent-dialog/src/workspace/workspace-files.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Modify: `apps/agent-dialog/src/security/auth.ts`
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/providers/provider-adapter.ts`
- Modify: `apps/agent-dialog/src/providers/fake-provider.ts`
- Test: `apps/agent-dialog/tests/workspace-files.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Test: `apps/agent-dialog/tests/session-subscription.test.ts`

### Control-plane

- Create: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/PreviewDescriptor.java`
- Create: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/PreviewRequest.java`
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/SandboxGateway.java`
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/FakeSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/client/CreateAgentDialogSessionRequest.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/agentdialog/HttpAgentDialogClient.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Test: `apps/control-plane/control-plane-agent-session/src/test/java/com/vibework/controlplane/session/AgentSessionServiceTest.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

### Web

- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/lib/api/control-plane-client.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
- Modify: `apps/web/src/components/preview/runtime-preview-placeholder.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`
- Test: `apps/web/src/pages/project-workspace-page.test.tsx`

### Examples and docs

- Create: `examples/smoke-workbench-runtime.sh`
- Modify: `README.md`

---

## Task 0: Runtime stability baseline（先清零再扩展）

**Files:**
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: 固化复现路径**

固定用一套最小路径复现当前问题并记录日志点：

1. 创建项目 -> 进入工作台。
2. 发一条短消息（例如 `你好`）。
3. 观察 SSE 连接状态是否从 `connected` 跳到 `reconnecting/failed`。

- [x] **Step 2: 修复消息入参与发送链路**

确保 Web 提交 body 始终满足 `input.text` 非空字符串，避免 `invalid_type expected string`。

- [x] **Step 3: 修复 SSE 稳定性**

对齐 yepanywhere 语义，确保：

1. EventSource 建连后能稳定收到 `connected -> replay -> live`。
2. 正常消息流不触发误判 `stream_error`。
3. 发生浏览器接管时，明确产出 `browser.takeover` 并关闭旧连接。

- [x] **Step 4: 回归单项目单会话约束**

验证：

1. 同一项目反复进入不创建第二个 session。
2. 第二浏览器进入时，第一浏览器收到接管事件并失效。

- [x] **Step 5: 运行基线验证**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS，且页面可连续多轮发消息不出现“重连中/failed”。

---

## Task 1: Agent-dialog workspace file API

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-path.ts`
- Create: `apps/agent-dialog/src/workspace/workspace-files.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/workspace-files.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 0: Check yepanywhere reference**

Before writing code, inspect yepanywhere server/client workspace or file-browser modules if present. Reuse its path normalization, hidden directory filtering, response shape, and client interaction style where they fit this project. Record any deliberate differences in the implementation note for the task.

- [x] **Step 1: Write failing workspace file tests**

Create `apps/agent-dialog/tests/workspace-files.test.ts`:

```ts
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { describe, expect, it } from "vitest"
import { listWorkspaceFiles, readWorkspaceFile } from "../src/workspace/workspace-files"

describe("workspace files", () => {
  it("lists and reads files inside the workspace", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"))
    mkdirSync(join(workspace, "src"), { recursive: true })
    writeFileSync(join(workspace, "src", "App.tsx"), "export function App() { return null }\n", "utf8")
    mkdirSync(join(workspace, "node_modules"), { recursive: true })
    writeFileSync(join(workspace, "node_modules", "hidden.js"), "hidden", "utf8")

    const files = listWorkspaceFiles({ workspacePath: workspace })
    expect(files.entries.map((entry) => entry.path)).toContain("src/App.tsx")
    expect(files.entries.map((entry) => entry.path)).not.toContain("node_modules/hidden.js")

    const read = readWorkspaceFile({ workspacePath: workspace, path: "src/App.tsx" })
    expect(read.content).toContain("export function App")
    expect(read.truncated).toBe(false)
  })

  it("rejects path traversal", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"))
    expect(() => readWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).toThrow("INVALID_FILE_PATH")
  })
})
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- workspace-files.test.ts
```

Expected: FAIL because `../src/workspace/workspace-files` does not exist.

- [x] **Step 3: Implement path guard**

Create `apps/agent-dialog/src/workspace/workspace-path.ts`:

```ts
import { relative, resolve, sep } from "node:path"

const HIDDEN_SEGMENTS = new Set([".git", "node_modules", ".agent-state"])

export function resolveWorkspacePath(workspacePath: string, requestedPath = "") {
  if (requestedPath.includes("\0") || /^[a-zA-Z]:/.test(requestedPath)) {
    throw new Error("INVALID_FILE_PATH")
  }
  if (requestedPath.startsWith("/") || requestedPath.startsWith("\\")) {
    throw new Error("INVALID_FILE_PATH")
  }
  const workspaceRoot = resolve(workspacePath)
  const target = resolve(workspaceRoot, requestedPath)
  const rel = relative(workspaceRoot, target)
  if (rel.startsWith("..") || rel === ".." || rel.includes(`..${sep}`)) {
    throw new Error("INVALID_FILE_PATH")
  }
  return { workspaceRoot, target, relativePath: rel === "" ? "" : rel.split(sep).join("/") }
}

export function isHiddenWorkspacePath(relativePath: string) {
  return relativePath.split("/").some((part) => HIDDEN_SEGMENTS.has(part))
}
```

- [x] **Step 4: Implement list/read helpers**

Create `apps/agent-dialog/src/workspace/workspace-files.ts`:

```ts
import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, join, relative, sep } from "node:path"
import { isHiddenWorkspacePath, resolveWorkspacePath } from "./workspace-path"

const DEFAULT_MAX_DEPTH = 8
const DEFAULT_MAX_ENTRIES = 1000
const DEFAULT_MAX_BYTES = 256 * 1024

export interface WorkspaceFileEntry {
  path: string
  name: string
  type: "file" | "directory"
  sizeBytes: number
  modifiedAt: string
  depth: number
}

export function listWorkspaceFiles(input: { workspacePath: string; maxDepth?: number; maxEntries?: number }) {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot
  const entries: WorkspaceFileEntry[] = []
  const maxDepth = input.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxEntries = input.maxEntries ?? DEFAULT_MAX_ENTRIES

  function walk(current: string, depth: number) {
    if (depth > maxDepth || entries.length >= maxEntries) return
    for (const child of readdirSync(current, { withFileTypes: true })) {
      const absolute = join(current, child.name)
      const rel = relative(root, absolute).split(sep).join("/")
      if (isHiddenWorkspacePath(rel)) continue
      const stat = statSync(absolute)
      entries.push({
        path: rel,
        name: basename(absolute),
        type: child.isDirectory() ? "directory" : "file",
        sizeBytes: child.isDirectory() ? 0 : stat.size,
        modifiedAt: stat.mtime.toISOString(),
        depth
      })
      if (child.isDirectory()) walk(absolute, depth + 1)
      if (entries.length >= maxEntries) return
    }
  }

  walk(root, 1)
  entries.sort((a, b) => a.path.localeCompare(b.path))
  return { workspacePath: root, entries, refreshedAt: new Date().toISOString() }
}

export function readWorkspaceFile(input: { workspacePath: string; path: string; maxBytes?: number }) {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path)
  if (isHiddenWorkspacePath(resolved.relativePath)) throw new Error("INVALID_FILE_PATH")
  const maxBytes = input.maxBytes ?? DEFAULT_MAX_BYTES
  const file = readFileSync(resolved.target)
  const truncated = file.length > maxBytes
  return {
    path: resolved.relativePath,
    content: file.subarray(0, maxBytes).toString("utf8"),
    encoding: "utf-8",
    truncated,
    sizeBytes: file.length
  }
}
```

- [x] **Step 5: Add agent-dialog routes**

In `apps/agent-dialog/src/routes/session-routes.ts`, add:

```ts
app.get("/v1/sessions/:sessionId/workspace/files", async (request, reply) => {
  const params = z.object({ sessionId: z.string() }).parse(request.params)
  const process = options.supervisor.requireProcess(params.sessionId)
  return {
    sessionId: params.sessionId,
    ...listWorkspaceFiles({ workspacePath: process.view.workspacePath })
  }
})

app.get("/v1/sessions/:sessionId/workspace/files/read", async (request, reply) => {
  const params = z.object({ sessionId: z.string() }).parse(request.params)
  const query = z.object({ path: z.string().min(1) }).parse(request.query)
  const process = options.supervisor.requireProcess(params.sessionId)
  return readWorkspaceFile({ workspacePath: process.view.workspacePath, path: query.path })
})
```

Map `INVALID_FILE_PATH` to `400` and missing files to `404 FILE_NOT_FOUND`.

- [x] **Step 6: Add route tests**

In `apps/agent-dialog/tests/session-routes.test.ts`, create a session whose `workspacePath` is a temp directory, then assert:

```ts
const filesResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files`
})
expect(filesResponse.statusCode).toBe(200)
expect(filesResponse.json().entries).toEqual(expect.arrayContaining([
  expect.objectContaining({ path: "src/App.tsx", type: "file" })
]))
```

And assert traversal fails:

```ts
const readResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${created.agentDialogSessionId}/workspace/files/read?path=../secret.txt`
})
expect(readResponse.statusCode).toBe(400)
```

- [x] **Step 7: Run checks**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

---

## Task 2: Web file tree through agent-dialog

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `apps/web/src/components/files/workspace-files-panel.tsx`
- Test: `apps/web/src/pages/project-workspace-page.test.tsx`

- [x] **Step 1: Add agent-dialog file client types**

In `apps/web/src/lib/api/agent-dialog-client.ts`, add:

```ts
export interface WorkspaceFileEntry {
  path: string
  name: string
  type: "file" | "directory" | string
  sizeBytes: number
  modifiedAt?: string | null
  depth: number
}

export interface WorkspaceFileList {
  sessionId: string
  workspacePath: string
  entries: WorkspaceFileEntry[]
  refreshedAt: string
}

export interface WorkspaceFileRead {
  path: string
  content: string
  encoding: string
  truncated: boolean
  sizeBytes: number
}
```

- [x] **Step 2: Add agent-dialog file API functions**

Add:

```ts
export async function listWorkspaceFiles(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<WorkspaceFileList> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files`,
    authInit(input.accessToken),
  )
  if (!response.ok) throw new Error(`文件列表读取失败：HTTP ${response.status}`)
  return response.json() as Promise<WorkspaceFileList>
}

export async function readWorkspaceFile(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  path: string
  accessToken?: string
}): Promise<WorkspaceFileRead> {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/read`)
  url.searchParams.set("path", input.path)
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) throw new Error(`文件读取失败：HTTP ${response.status}`)
  return response.json() as Promise<WorkspaceFileRead>
}
```

Add `authInit(accessToken)` as a shared helper returning an Authorization header only when token exists.

- [x] **Step 3: Update workspace hook**

Change `useProjectWorkspaceSession` so `filesQuery` waits for `sessionQuery.data`, then calls `listWorkspaceFiles` using `sessionView.sandbox.agentDialogPublicBaseUrl` and `sessionView.session.agentDialogSessionId`.

- [x] **Step 4: Write page test**

Mock the agent-dialog `/workspace/files` response with `src/App.tsx`, click the file, mock `/workspace/files/read`, and assert content appears.

- [x] **Step 5: Render file tree and preview**

Update `WorkspaceFilesPanel` to render rows from `entries`, use `depth` for padding, and show a read-only `pre` block for selected file content. Show a `truncated` badge when true.

- [x] **Step 6: Run Web checks**

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 3: Preview descriptor and Web iframe

**Files:**
- Create: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/PreviewDescriptor.java`
- Create: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/PreviewRequest.java`
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/SandboxGateway.java`
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/FakeSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `apps/web/src/lib/api/control-plane-client.ts`
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`

- [x] **Step 0: Check yepanywhere reference**

Inspect yepanywhere preview/runtime panel behavior if present. Reuse the user-facing state model where it matches `not_configured/starting/ready/failed`, but keep endpoint discovery in Java control-plane because this project owns OpenSandbox lifecycle there.

- [x] **Step 1: Add preview DTOs**

```java
public record PreviewRequest(String sandboxId, int port) {}
```

```java
public record PreviewDescriptor(
    String status,
    Integer port,
    String url,
    String source,
    Instant checkedAt,
    String message
) {}
```

- [x] **Step 2: Extend gateway for preview only**

```java
public interface SandboxGateway {
  SandboxInstance create(CreateSandboxRequest request);

  PreviewDescriptor getPreview(PreviewRequest request);
}
```

Do not add file list or file read methods to `SandboxGateway`.

- [x] **Step 3: Fake preview behavior**

If configured port is <= 0, return `not_configured`. Otherwise return:

```java
new PreviewDescriptor("ready", port, "http://127.0.0.1:" + port, "configured", clock.instant(), null)
```

- [x] **Step 4: OpenSandbox preview behavior**

Use the official SDK:

```java
SandboxEndpoint endpoint = sandbox.getEndpoint(request.port());
```

Normalize endpoint to `http://` if needed. On SDK exception, return `failed` with message.

- [x] **Step 5: Add control-plane API**

Add `GET /projects/{projectId}/preview`. `AgentSessionService` returns `not_configured` if no sandbox binding exists or preview port is not configured.

- [x] **Step 6: Update Web preview component**

Render URL bar, iframe for `status=ready`, refresh button, external open button, and explicit state messages for `not_configured/starting/failed`.

- [x] **Step 7: Run checks**

Run:

```bash
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 4: Transcript persistence and API

**Files:**
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Test: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 0: Check yepanywhere reference**

Inspect yepanywhere transcript persistence and replay merge logic. Prefer its event ordering, replay gap handling, and persisted/live merge semantics unless they conflict with this project's single-session constraint.

- [x] **Step 1: Add failing persistence test**

In `dialog-process.test.ts`, queue a fake message, wait for completion, then assert `transcript-events.jsonl` contains `message.user` and `turn.completed`.

- [x] **Step 2: Extend store**

Add:

```ts
appendTranscriptEvent(event: AgentEventEnvelope): void
loadTranscript(input: { afterSeq?: number; limit?: number }): { events: AgentEventEnvelope[]; latestSeq: number; hasMore: boolean }
```

Do not persist `heartbeat`.

- [x] **Step 3: Persist from `appendEvent`**

In `DialogProcess.appendEvent`, after replay buffer append, call `stateStore.appendTranscriptEvent(envelope)`.

- [x] **Step 4: Add transcript route**

Add:

```ts
app.get("/v1/sessions/:sessionId/transcript", async (request, reply) => {
  const params = z.object({ sessionId: z.string() }).parse(request.params)
  const query = z.object({
    afterSeq: z.coerce.number().optional(),
    limit: z.coerce.number().min(1).max(1000).default(500)
  }).parse(request.query)
  const process = options.supervisor.requireProcess(params.sessionId)
  return process.loadTranscript(query)
})
```

- [x] **Step 5: Run agent-dialog checks**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

---

## Task 5: Session restore after agent-dialog restart

**Files:**
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/client/CreateAgentDialogSessionRequest.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/agentdialog/HttpAgentDialogClient.java`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`

- [x] **Step 1: Add restore fields**

Extend agent-dialog create session schema:

```ts
requestedSessionId: z.string().optional(),
restorePolicy: z.enum(["create", "restore_or_create"]).default("create")
```

- [x] **Step 2: Load stored session**

Add `RuntimeStateStore.loadSession()` returning the persisted `session.json` or null.

- [x] **Step 3: Implement `ensureSession`**

In `SessionSupervisor`:

```ts
ensureSession(input: CreateSessionInput & { requestedSessionId?: string; restorePolicy?: "create" | "restore_or_create" }) {
  if (input.requestedSessionId && this.processes.has(input.requestedSessionId)) {
    return this.processes.get(input.requestedSessionId)!.snapshot()
  }
  if (input.restorePolicy === "restore_or_create" && input.requestedSessionId) {
    const restored = this.restoreSession(input)
    if (restored) return restored.snapshot()
  }
  return this.createSession(input)
}
```

- [x] **Step 4: Control-plane restore request**

When an existing `AgentSessionRecord` has `agentDialogSessionId`, send it as `requestedSessionId` with `restorePolicy=restore_or_create` during session creation/recovery.

- [x] **Step 5: Add route test**

Create a session, stop using the in-memory supervisor by creating a new app instance with the same stateRoot, POST `/v1/sessions` with `requestedSessionId` and assert the same id is returned.

- [x] **Step 6: Run checks**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

Expected: PASS.

---

## Task 6: Web transcript merge on reload/reconnect

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Test: `apps/web/src/lib/agent-events/event-reducer.test.ts`

- [x] **Step 1: Add transcript client**

```ts
export async function loadAgentTranscript(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  afterSeq?: number
  accessToken?: string
}): Promise<{ events: AgentEventEnvelope[]; latestSeq: number; hasMore: boolean }> {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/transcript`)
  if (input.afterSeq !== undefined) url.searchParams.set("afterSeq", String(input.afterSeq))
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) throw new Error(`transcript failed: HTTP ${response.status}`)
  return response.json()
}
```

- [x] **Step 2: Add reducer dedupe**

Dedupe by `seq`; when `seq` is missing, dedupe by `type + runId + messageId`.

- [x] **Step 3: Load transcript before SSE live state**

In the stream hook, load transcript after sessionView is ready, reduce those events, then connect EventSource. On `replay_gap`, call transcript with `afterSeq=lastSeq`.

- [x] **Step 4: Run Web checks**

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 7: Approval API and Web actions

**Files:**
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/src/providers/fake-provider.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`
- Test: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 0: Check yepanywhere reference**

Inspect yepanywhere approval request/resolution API and UI. Reuse its approval state names and card behavior where possible, then adapt provider-specific execution to the current fake/Codex/Claude adapters.

- [x] **Step 1: Add fake approval trigger**

In `FakeProvider`, when input text contains `/approve-demo`, emit `approval.requested` before assistant reply.

- [x] **Step 2: Add approval store**

Persist pending approvals to `pending-approvals.json`:

```ts
interface PendingApproval {
  approvalId: string
  runId: string
  title: string
  body?: string
  createdAt: string
}
```

- [x] **Step 3: Add process resolver**

Add `resolveApproval(approvalId, decision)` on `DialogProcess`. It removes the pending approval, emits `approval.resolved`, and returns `{ accepted: true }`.

- [x] **Step 4: Add route**

Add:

```ts
app.post("/v1/sessions/:sessionId/approvals/:approvalId", async (request, reply) => {
  const params = z.object({ sessionId: z.string(), approvalId: z.string() }).parse(request.params)
  const body = z.object({
    decision: z.enum(["approved", "denied"]),
    comment: z.string().optional(),
    client: z.object({ browserClientId: z.string().optional() }).optional()
  }).parse(request.body)
  return options.supervisor.requireProcess(params.sessionId).resolveApproval(params.approvalId, body)
})
```

- [x] **Step 5: Add Web client and buttons**

Add `resolveApproval` to `agent-dialog-client.ts`. In `AgentDialogPanel`, render Approve and Deny buttons for each pending approval. Disable buttons while resolving.

- [x] **Step 6: Run checks**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 8: Runtime access token（后置，不阻塞功能闭环）

**Files:**
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/dto/ProjectSessionView.java`
- Create: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/RuntimeAccessTokenService.java`
- Modify: `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify: `apps/agent-dialog/src/security/auth.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`

- [ ] **Step 1: Add token service**

Implement HMAC SHA-256 token with payload:

```json
{
  "projectId": "project_x",
  "agentDialogSessionId": "adlg_x",
  "browserClientId": "browser_x",
  "exp": 1778220000
}
```

Use `VIBE_WORK_RUNTIME_TOKEN_SECRET`; if missing, keep `authMode=none`.

- [ ] **Step 2: Extend runtimeAccess DTO**

```java
public record RuntimeAccessView(String authMode, String accessToken, Instant expiresAt) {}
```

For `none`, return `accessToken=null` and `expiresAt=null`.

- [ ] **Step 3: Validate browser token in agent-dialog**

Add `assertRuntimeAccess(request, sessionId, tokenSecret)` that accepts:

- `Authorization: Bearer <token>` for fetch requests.
- `accessToken=<token>` query parameter for SSE.

Validate signature, expiry, and session id. Apply it to messages, files, transcript, approvals and SSE routes.

- [ ] **Step 4: Pass token from Web**

Fetch APIs add Authorization header. `createAgentEventSource` appends `accessToken` query parameter when provided.

- [ ] **Step 5: Run checks**

Run:

```bash
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 9: Smoke script and README收口

**Files:**
- Create: `examples/smoke-workbench-runtime.sh`
- Modify: `README.md`

- [x] **Step 1: Add smoke script**

Create `examples/smoke-workbench-runtime.sh` with this exact flow:

1. Create project.
2. Create session.
3. Call agent-dialog workspace file list.
4. Read one known file from agent-dialog if fake workspace was provided.
5. Fetch control-plane preview descriptor.
6. Connect SSE.
7. Send `/approve-demo`.
8. Resolve approval.
9. Reload transcript.
10. Recreate session with restore policy through control-plane flow.

The script accepts these environment variables:

```bash
CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080
PROVIDER=codex
WORKSPACE_FIXTURE=/tmp/vibe-work-smoke-workspace
REQUIRE_PREVIEW_READY=false
REQUIRE_RUNTIME_TOKEN=false
```

补充：当前 `codex/claude` provider 默认不保证触发 `/approve-demo` 的 `approval.requested`，脚本默认记录 WARN 并继续；如需强校验可设置 `REQUIRE_APPROVAL=true`。

- [x] **Step 2: Update README**

Register both docs:

- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`
- `docs/superpowers/plans/2026-05-08-post-yepanywhere-runtime-closure-execution-plan.md`

Use this status sentence:

```text
下一步按 post-yepanywhere runtime closure 计划推进：稳定性清零 -> agent-dialog 文件系统 -> transcript/session 恢复 -> approval -> preview/runtime -> runtime token（后置）。
```

- [x] **Step 3: Final verification**

Run:

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

Expected: all commands exit 0. If OpenSandbox server or real provider credentials are unavailable, record that only local/fake runtime verification was executed.

---

## Implementation Order

Run tasks in strict order:

1. Runtime stability baseline（Task 0）。
2. Agent-dialog workspace file API（Task 1）。
3. Web file tree through agent-dialog（Task 2）。
4. Transcript persistence（Task 4）。
5. Session restore（Task 5）。
6. Web transcript merge（Task 6）。
7. Approval API and UI（Task 7）。
8. Preview descriptor and iframe（Task 3，后移）。
9. Runtime access token（Task 8，后置增强，不阻塞前 8 项功能验收）。
10. Smoke script and README（Task 9）。

Each task must leave the repo in a testable state. Do not batch unrelated tasks into one commit.

## Self-review Notes

- No third standalone checklist is created; validation is embedded per task.
- Workspace files are read by `agent-dialog`, not `control-plane`.
- OpenSandbox SDK remains needed for sandbox lifecycle and preview endpoint lookup, not for workspace file reads.
- Runtime token is optional in development and applies to messages, SSE, files, transcript and approvals.
- Preview does not auto-start applications; it only exposes configured or reported ports.
- Approval starts with fake provider/API/UI closure before full provider-native approval mapping.

# Workspace Terminal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the workspace terminal tool with xterm.js in Web, node-pty in agent-dialog, and a runtime-token protected WebSocket bridge to a sandbox shell.

**Architecture:** `agent-dialog` owns terminal session lifecycle and PTY processes; `web` owns one shared terminal state that can render either in the bottom `终端 / 控制台 / 输出` panel or in an expanded `TerminalTab`; `control-plane` stays unchanged and only provides existing sandbox endpoint/runtime token through the session view. The first version is a single interactive terminal per Agent Dialog session, with process isolation from provider runs, no durable terminal history, and no second PTY when the user opens the terminal tab.

**Tech Stack:** TypeScript, Fastify, WebSocket, `node-pty`, React, Vite, Vitest, Testing Library, `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-web-links`.

---

## Source Specs

- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`
- `docs/superpowers/specs/2026-05-13-workspace-terminal-design.md`

## File Structure

### Agent-dialog

- Modify `apps/agent-dialog/package.json`
  - Add `node-pty`.
- Create `apps/agent-dialog/src/terminal/terminal-types.ts`
  - Shared terminal request, response, client frame, server frame, and state types.
- Create `apps/agent-dialog/src/terminal/terminal-session.ts`
  - Wrap one PTY process, ring buffer, resize, input, close, and status emission.
- Create `apps/agent-dialog/src/terminal/terminal-manager.ts`
  - Own terminal sessions per `agentDialogSessionId`, enforce one terminal per session in MVP, reconnect grace, and cleanup.
- Modify `apps/agent-dialog/src/routes/session-routes.ts`
  - Add terminal create, WebSocket, and delete routes under `/v1/sessions/:sessionId/terminals`.
- Test `apps/agent-dialog/tests/terminal/terminal-session.test.ts`
  - Unit test status, ring buffer, resize, input forwarding with a fake PTY adapter.
- Test `apps/agent-dialog/tests/terminal/terminal-manager.test.ts`
  - Unit test single-terminal limit, reconnect grace, and idempotent cleanup.
- Test `apps/agent-dialog/tests/session-routes.test.ts`
  - Route test token-protected terminal create/delete and rejected invalid session.

### Web

- Modify `apps/web/package.json`
  - Add `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/addon-web-links`.
- Modify `apps/web/src/index.css`
  - Import xterm stylesheet and add terminal tab layout styles.
- Modify `apps/web/src/lib/api/agent-dialog-client.ts`
  - Add terminal create/delete types and helpers.
- Create `apps/web/src/components/terminal/terminal-panel.tsx`
  - Shared xterm.js renderer used by both the bottom terminal panel and the expanded terminal tab.
- Create `apps/web/src/components/terminal/terminal-status-bar.tsx`
  - Small header for cwd, connection state, process status, exit code and actions.
- Create `apps/web/src/components/terminal/terminal-session-provider.tsx`
  - Own the single terminal session state, WebSocket lifecycle, xterm buffer, resize, input/output, clear, close, and reconnect behavior.
- Modify `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - Replace the placeholder bottom terminal area with the shared terminal panel in compact mode.
- Modify `apps/web/src/components/tools/workspace-tool-hub.tsx`
  - Mark `terminal` available and route click into the expanded view of the shared terminal.
- Modify `apps/web/src/pages/project-workspace-page.tsx`
  - Add `TerminalTab` type, tab opening/focusing, shared terminal provider placement, and render `TerminalPanel` in expanded mode.
- Test `apps/web/tests/components/terminal/terminal-panel.test.tsx`
  - Test create call, compact/expanded rendering, disabled state, clear button, close terminal button, and status rendering with mocked WebSocket/xterm.
- Test `apps/web/tests/components/terminal/terminal-session-provider.test.tsx`
  - Test bottom and expanded views share the same session, opening the tab does not create another terminal, and closing the tab keeps the PTY alive.
- Test `apps/web/tests/pages/project-workspace-page.test.tsx`
  - Test clicking terminal tool opens/focuses terminal tab and keeps the bottom terminal session attached.

### Docs

- Create `docs/protocols/workspace-terminal.md`
  - Current protocol for terminal HTTP/WebSocket API, lifecycle, frame schema, and safety boundaries.
- Modify `docs/protocols/README.md`
  - Add terminal protocol entry.
- Modify `docs/modules/agent-dialog/README.md`
  - Add terminal PTY service responsibility.
- Modify `docs/modules/web/README.md`
  - Add shared bottom terminal and expanded terminal tab responsibility.
- Modify `README.md`
  - Register this implementation plan and protocol.

---

## Task 1: Agent-dialog Terminal Types and PTY Abstraction

**Files:**
- Create: `apps/agent-dialog/src/terminal/terminal-types.ts`
- Create: `apps/agent-dialog/src/terminal/terminal-session.ts`
- Test: `apps/agent-dialog/tests/terminal/terminal-session.test.ts`

- [ ] **Step 1: Add shared terminal types**

Create `apps/agent-dialog/src/terminal/terminal-types.ts`:

```ts
export type TerminalProcessStatus = "running" | "exited" | "killed" | "failed"

export type TerminalConnectionStatus = "connecting" | "connected" | "reconnecting" | "closed" | "failed"

export interface CreateTerminalRequest {
  cwd?: string
  cols?: number
  rows?: number
  shell?: "default"
}

export interface CreateTerminalResponse {
  terminalId: string
  cwd: string
  status: TerminalProcessStatus
  webSocketUrl: string
}

export type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" }

export type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: TerminalProcessStatus; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" }

export interface TerminalSnapshot {
  terminalId: string
  sessionId: string
  cwd: string
  status: TerminalProcessStatus
  exitCode?: number
  signal?: string
  buffer: string
}
```

- [ ] **Step 2: Add PTY adapter interfaces**

Create `apps/agent-dialog/src/terminal/terminal-session.ts` with the adapter interface and constructor:

```ts
import { EventEmitter } from "node:events"
import type { TerminalProcessStatus, TerminalServerFrame, TerminalSnapshot } from "./terminal-types"

export interface PtyProcess {
  pid: number
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(signal?: string): void
  onData(listener: (data: string) => void): void
  onExit(listener: (event: { exitCode: number; signal?: string }) => void): void
}

export interface TerminalSessionOptions {
  terminalId: string
  sessionId: string
  cwd: string
  cols: number
  rows: number
  maxBufferBytes: number
  pty: PtyProcess
}

export class TerminalSession extends EventEmitter {
  private status: TerminalProcessStatus = "running"
  private exitCode: number | undefined
  private signal: string | undefined
  private buffer = ""

  constructor(private readonly options: TerminalSessionOptions) {
    super()
    options.pty.onData((data) => this.handleData(data))
    options.pty.onExit((event) => this.handleExit(event))
  }

  readyFrame(): TerminalServerFrame {
    return {
      type: "ready",
      terminalId: this.options.terminalId,
      cwd: this.options.cwd,
      cols: this.options.cols,
      rows: this.options.rows,
    }
  }

  write(data: string) {
    if (this.status !== "running") {
      return
    }
    this.options.pty.write(data)
  }

  resize(cols: number, rows: number) {
    if (this.status !== "running") {
      return
    }
    this.options.pty.resize(cols, rows)
  }

  close(signal = "SIGTERM") {
    if (this.status !== "running") {
      return
    }
    this.status = "killed"
    this.options.pty.kill(signal)
    this.emitFrame({ type: "closed" })
  }

  snapshot(): TerminalSnapshot {
    return {
      terminalId: this.options.terminalId,
      sessionId: this.options.sessionId,
      cwd: this.options.cwd,
      status: this.status,
      exitCode: this.exitCode,
      signal: this.signal,
      buffer: this.buffer,
    }
  }

  private handleData(data: string) {
    this.buffer = trimBuffer(this.buffer + data, this.options.maxBufferBytes)
    this.emitFrame({ type: "data", data })
  }

  private handleExit(event: { exitCode: number; signal?: string }) {
    this.status = this.status === "killed" ? "killed" : "exited"
    this.exitCode = event.exitCode
    this.signal = event.signal
    this.emitFrame({ type: "status", status: this.status, exitCode: this.exitCode, signal: this.signal })
    this.emitFrame({ type: "closed" })
  }

  private emitFrame(frame: TerminalServerFrame) {
    this.emit("frame", frame)
  }
}

function trimBuffer(value: string, maxBytes: number) {
  const bytes = Buffer.byteLength(value, "utf8")
  if (bytes <= maxBytes) {
    return value
  }
  return Buffer.from(value, "utf8").subarray(bytes - maxBytes).toString("utf8")
}
```

- [ ] **Step 3: Write terminal session tests**

Create `apps/agent-dialog/tests/terminal/terminal-session.test.ts`:

```ts
import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"
import { TerminalSession, type PtyProcess } from "../../src/terminal/terminal-session"

class FakePty extends EventEmitter implements PtyProcess {
  pid = 42
  write = vi.fn()
  resize = vi.fn()
  kill = vi.fn()
  onData(listener: (data: string) => void) {
    this.on("data", listener)
  }
  onExit(listener: (event: { exitCode: number; signal?: string }) => void) {
    this.on("exit", listener)
  }
  emitData(data: string) {
    this.emit("data", data)
  }
  emitExit(exitCode: number, signal?: string) {
    this.emit("exit", { exitCode, signal })
  }
}

function createSession(maxBufferBytes = 1024) {
  const pty = new FakePty()
  const session = new TerminalSession({
    terminalId: "term_1",
    sessionId: "session_1",
    cwd: "/workspace/projects/project_1",
    cols: 120,
    rows: 32,
    maxBufferBytes,
    pty,
  })
  return { session, pty }
}

describe("TerminalSession", () => {
  it("emits data frames and stores a bounded buffer", () => {
    const { session, pty } = createSession(5)
    const frames: unknown[] = []
    session.on("frame", (frame) => frames.push(frame))

    pty.emitData("hello")
    pty.emitData(" world")

    expect(frames).toContainEqual({ type: "data", data: "hello" })
    expect(frames).toContainEqual({ type: "data", data: " world" })
    expect(session.snapshot().buffer).toBe("world")
  })

  it("forwards input and resize to the pty while running", () => {
    const { session, pty } = createSession()
    session.write("pwd\\n")
    session.resize(80, 24)
    expect(pty.write).toHaveBeenCalledWith("pwd\\n")
    expect(pty.resize).toHaveBeenCalledWith(80, 24)
  })

  it("emits status and closed when the pty exits", () => {
    const { session, pty } = createSession()
    const frames: unknown[] = []
    session.on("frame", (frame) => frames.push(frame))

    pty.emitExit(0)

    expect(frames).toContainEqual({ type: "status", status: "exited", exitCode: 0, signal: undefined })
    expect(frames).toContainEqual({ type: "closed" })
    expect(session.snapshot().status).toBe("exited")
  })
})
```

- [ ] **Step 4: Run the focused test**

Run:

```bash
pnpm --dir apps/agent-dialog test -- terminal-session
```

Expected: PASS.

---

## Task 2: Agent-dialog Terminal Manager and Routes

**Files:**
- Modify: `apps/agent-dialog/package.json`
- Create: `apps/agent-dialog/src/terminal/terminal-manager.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/terminal/terminal-manager.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Add node-pty dependency**

Run:

```bash
pnpm --dir apps/agent-dialog add node-pty
```

Expected: `apps/agent-dialog/package.json` and lockfile update.

- [ ] **Step 2: Add terminal manager**

Create `apps/agent-dialog/src/terminal/terminal-manager.ts`:

```ts
import os from "node:os"
import path from "node:path"
import pty from "node-pty"
import { randomUUID } from "node:crypto"
import { TerminalSession } from "./terminal-session"
import type { CreateTerminalRequest, CreateTerminalResponse } from "./terminal-types"

export interface TerminalManagerOptions {
  maxBufferBytes: number
  maxSessionsPerAgentSession: number
}

export interface CreateTerminalOptions {
  sessionId: string
  workspacePath: string
  request: CreateTerminalRequest
}

export class TerminalManager {
  private readonly sessions = new Map<string, TerminalSession>()
  private readonly terminalByAgentSession = new Map<string, string>()

  constructor(private readonly options: TerminalManagerOptions) {}

  createTerminal({ sessionId, workspacePath, request }: CreateTerminalOptions): CreateTerminalResponse {
    const existingTerminalId = this.terminalByAgentSession.get(sessionId)
    if (existingTerminalId) {
      const existing = this.sessions.get(existingTerminalId)
      if (existing?.snapshot().status === "running") {
        return toCreateResponse(existing.snapshot())
      }
    }

    const cwd = resolveTerminalCwd(workspacePath, request.cwd)
    const cols = clampDimension(request.cols ?? 120, 20, 300)
    const rows = clampDimension(request.rows ?? 32, 8, 120)
    const terminalId = `term_${randomUUID()}`
    const shell = resolveShell()
    const process = pty.spawn(shell, [], {
      name: "xterm-256color",
      cwd,
      cols,
      rows,
      env: { ...process.env, TERM: "xterm-256color" },
    })
    const session = new TerminalSession({
      terminalId,
      sessionId,
      cwd,
      cols,
      rows,
      maxBufferBytes: this.options.maxBufferBytes,
      pty: process,
    })

    this.sessions.set(terminalId, session)
    this.terminalByAgentSession.set(sessionId, terminalId)
    session.on("frame", (frame) => {
      if (frame.type === "closed") {
        this.sessions.delete(terminalId)
        this.terminalByAgentSession.delete(sessionId)
      }
    })

    return toCreateResponse(session.snapshot())
  }

  getTerminal(terminalId: string) {
    return this.sessions.get(terminalId)
  }

  closeTerminal(sessionId: string, terminalId: string) {
    const terminal = this.sessions.get(terminalId)
    if (!terminal) {
      return
    }
    if (terminal.snapshot().sessionId !== sessionId) {
      throw new Error("TERMINAL_SESSION_MISMATCH")
    }
    terminal.close()
    this.sessions.delete(terminalId)
    this.terminalByAgentSession.delete(sessionId)
  }
}

function toCreateResponse(snapshot: ReturnType<TerminalSession["snapshot"]>): CreateTerminalResponse {
  return {
    terminalId: snapshot.terminalId,
    cwd: snapshot.cwd,
    status: snapshot.status,
    webSocketUrl: `/v1/sessions/${snapshot.sessionId}/terminals/${snapshot.terminalId}/ws`,
  }
}

function resolveShell() {
  if (process.env.SHELL) {
    return process.env.SHELL
  }
  return os.platform() === "win32" ? "powershell.exe" : "/bin/sh"
}

function resolveTerminalCwd(workspacePath: string, requestedCwd?: string) {
  if (!requestedCwd || requestedCwd === workspacePath) {
    return workspacePath
  }
  const resolved = path.resolve(requestedCwd)
  const workspace = path.resolve(workspacePath)
  if (!resolved.startsWith(workspace)) {
    throw new Error("TERMINAL_CWD_OUTSIDE_WORKSPACE")
  }
  return resolved
}

function clampDimension(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return min
  }
  return Math.min(max, Math.max(min, Math.floor(value)))
}
```

- [ ] **Step 3: Wire terminal manager into session routes**

Modify `apps/agent-dialog/src/routes/session-routes.ts`:

```ts
import { TerminalManager } from "../terminal/terminal-manager"
import type { TerminalClientFrame } from "../terminal/terminal-types"
```

Create one manager near existing route setup:

```ts
const terminalManager = new TerminalManager({
  maxBufferBytes: Number(process.env.TERMINAL_MAX_OUTPUT_BUFFER_BYTES ?? 1024 * 1024),
  maxSessionsPerAgentSession: 1,
})
```

Add routes inside the existing session route plugin:

```ts
app.post("/v1/sessions/:sessionId/terminals", async (request, reply) => {
  const session = sessionSupervisor.getSession(request.params.sessionId)
  const result = terminalManager.createTerminal({
    sessionId: session.id,
    workspacePath: session.workspacePath,
    request: request.body as CreateTerminalRequest,
  })
  return reply.send(result)
})

app.delete("/v1/sessions/:sessionId/terminals/:terminalId", async (request, reply) => {
  const params = request.params as { sessionId: string; terminalId: string }
  terminalManager.closeTerminal(params.sessionId, params.terminalId)
  return reply.send({ terminalId: params.terminalId, closed: true })
})
```

If the current Fastify server has no WebSocket plugin installed, add `@fastify/websocket` in the same task and register it before routes. Then add:

```ts
app.get("/v1/sessions/:sessionId/terminals/:terminalId/ws", { websocket: true }, (socket, request) => {
  const params = request.params as { sessionId: string; terminalId: string }
  const terminal = terminalManager.getTerminal(params.terminalId)
  if (!terminal || terminal.snapshot().sessionId !== params.sessionId) {
    socket.close()
    return
  }

  socket.send(JSON.stringify(terminal.readyFrame()))
  const onFrame = (frame: unknown) => socket.send(JSON.stringify(frame))
  terminal.on("frame", onFrame)
  socket.on("message", (raw) => {
    const frame = JSON.parse(String(raw)) as TerminalClientFrame
    if (frame.type === "input") terminal.write(frame.data)
    if (frame.type === "resize") terminal.resize(frame.cols, frame.rows)
    if (frame.type === "close") terminal.close()
  })
  socket.on("close", () => terminal.off("frame", onFrame))
})
```

Keep the existing runtime token guard pattern for browser API routes. If the project already centralizes auth in a preHandler, attach the terminal routes to the same guarded scope.

- [ ] **Step 4: Add terminal manager tests**

Create `apps/agent-dialog/tests/terminal/terminal-manager.test.ts` with dependency injection if needed. If direct `node-pty` import blocks unit testing, extract a `PtyFactory` parameter before writing the test:

```ts
import { describe, expect, it } from "vitest"
import { TerminalManager } from "../../src/terminal/terminal-manager"

describe("TerminalManager", () => {
  it("rejects cwd outside workspace", () => {
    const manager = new TerminalManager({ maxBufferBytes: 1024, maxSessionsPerAgentSession: 1 })
    expect(() =>
      manager.createTerminal({
        sessionId: "session_1",
        workspacePath: "/workspace/projects/project_1",
        request: { cwd: "/etc" },
      }),
    ).toThrow("TERMINAL_CWD_OUTSIDE_WORKSPACE")
  })
})
```

- [ ] **Step 5: Run focused agent-dialog tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- terminal
pnpm --dir apps/agent-dialog test -- session-routes
```

Expected: PASS.

---

## Task 3: Web Terminal API Client

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Test: `apps/web/tests/lib/api/agent-dialog-client.test.ts`

- [ ] **Step 1: Add terminal API types**

Modify `apps/web/src/lib/api/agent-dialog-client.ts`:

```ts
export interface CreateTerminalInput {
  cwd?: string
  cols?: number
  rows?: number
  shell?: "default"
}

export interface CreateTerminalResult {
  terminalId: string
  cwd: string
  status: "running" | "exited" | "killed" | "failed"
  webSocketUrl: string
}

export type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: "running" | "exited" | "killed"; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" }

export type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" }
```

- [ ] **Step 2: Add create/delete helpers**

In `agent-dialog-client.ts`, add helpers following existing fetch style:

```ts
export async function createTerminalSession({
  agentDialogBaseUrl,
  agentDialogSessionId,
  accessToken,
  input,
}: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  input: CreateTerminalInput
}): Promise<CreateTerminalResult> {
  const response = await fetch(`${agentDialogBaseUrl}/v1/sessions/${agentDialogSessionId}/terminals`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(`终端创建失败：${response.status}`)
  }
  return response.json()
}

export async function closeTerminalSession({
  agentDialogBaseUrl,
  agentDialogSessionId,
  terminalId,
  accessToken,
}: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  terminalId: string
  accessToken?: string
}): Promise<void> {
  const response = await fetch(`${agentDialogBaseUrl}/v1/sessions/${agentDialogSessionId}/terminals/${terminalId}`, {
    method: "DELETE",
    headers: accessToken ? { authorization: `Bearer ${accessToken}` } : undefined,
  })
  if (!response.ok) {
    throw new Error(`终端关闭失败：${response.status}`)
  }
}
```

- [ ] **Step 3: Add API client tests**

If no API client tests exist yet, create `apps/web/tests/lib/api/agent-dialog-client.test.ts`:

```ts
import { afterEach, describe, expect, it, vi } from "vitest"
import { closeTerminalSession, createTerminalSession } from "@/lib/api/agent-dialog-client"

describe("terminal API client", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("creates a terminal with runtime token", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ terminalId: "term_1", cwd: "/workspace/project", status: "running", webSocketUrl: "/ws" }), { status: 200 }),
    )

    const result = await createTerminalSession({
      agentDialogBaseUrl: "http://agent-dialog",
      agentDialogSessionId: "session_1",
      accessToken: "token",
      input: { cols: 80, rows: 24 },
    })

    expect(result.terminalId).toBe("term_1")
    expect(fetchMock).toHaveBeenCalledWith(
      "http://agent-dialog/v1/sessions/session_1/terminals",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ authorization: "Bearer token" }),
      }),
    )
  })

  it("closes a terminal", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }))
    await closeTerminalSession({
      agentDialogBaseUrl: "http://agent-dialog",
      agentDialogSessionId: "session_1",
      terminalId: "term_1",
    })
    expect(fetchMock).toHaveBeenCalledWith(
      "http://agent-dialog/v1/sessions/session_1/terminals/term_1",
      expect.objectContaining({ method: "DELETE" }),
    )
  })
})
```

- [ ] **Step 4: Run focused Web client tests**

Run:

```bash
pnpm --dir apps/web test -- agent-dialog-client
```

Expected: PASS.

---

## Task 4: Web TerminalPanel with xterm.js

**Files:**
- Modify: `apps/web/package.json`
- Modify: `apps/web/src/index.css`
- Create: `apps/web/src/components/terminal/terminal-status-bar.tsx`
- Create: `apps/web/src/components/terminal/terminal-panel.tsx`
- Test: `apps/web/tests/components/terminal/terminal-panel.test.tsx`

- [ ] **Step 1: Add xterm dependencies**

Run:

```bash
pnpm --dir apps/web add @xterm/xterm @xterm/addon-fit @xterm/addon-web-links
```

Expected: `apps/web/package.json` and lockfile update.

- [ ] **Step 2: Add terminal styles**

Modify `apps/web/src/index.css`:

```css
@import "@xterm/xterm/css/xterm.css";
```

Add component styles:

```css
@layer components {
  .workspace-terminal {
    @apply flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background;
  }

  .workspace-terminal__host {
    @apply min-h-0 min-w-0 flex-1 overflow-hidden rounded-b-lg border-x border-b border-border bg-black p-2;
  }

  .workspace-terminal__host .xterm {
    height: 100%;
  }
}
```

- [ ] **Step 3: Create status bar component**

Create `apps/web/src/components/terminal/terminal-status-bar.tsx`:

```tsx
import { RotateCcw, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"

interface TerminalStatusBarProps {
  cwd?: string
  connectionState: "idle" | "connecting" | "connected" | "reconnecting" | "closed" | "failed"
  processStatus?: "running" | "exited" | "killed" | "failed"
  exitCode?: number
  errorMessage?: string
  onClear: () => void
  onReconnect: () => void
  onClose: () => void
}

export function TerminalStatusBar({
  cwd,
  connectionState,
  processStatus,
  exitCode,
  errorMessage,
  onClear,
  onReconnect,
  onClose,
}: TerminalStatusBarProps) {
  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-3 rounded-t-lg border border-border bg-card px-3">
      <div className="min-w-0">
        <div className="truncate text-xs font-medium">{cwd ?? "等待终端连接"}</div>
        <div className="truncate text-[11px] text-muted-foreground">
          {connectionState}
          {processStatus ? ` · ${processStatus}` : ""}
          {typeof exitCode === "number" ? ` · exit ${exitCode}` : ""}
          {errorMessage ? ` · ${errorMessage}` : ""}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" variant="outline" size="icon-sm" aria-label="清屏" onClick={onClear}>
          <Trash2 />
        </Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label="重连终端" onClick={onReconnect}>
          <RotateCcw />
        </Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label="关闭终端" onClick={onClose}>
          <X />
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Create TerminalPanel**

Create `apps/web/src/components/terminal/terminal-panel.tsx`:

```tsx
import { useCallback, useEffect, useRef, useState } from "react"
import { Terminal } from "@xterm/xterm"
import { FitAddon } from "@xterm/addon-fit"
import { WebLinksAddon } from "@xterm/addon-web-links"
import { createTerminalSession, closeTerminalSession, type TerminalServerFrame } from "@/lib/api/agent-dialog-client"
import { TerminalStatusBar } from "./terminal-status-bar"

interface TerminalPanelProps {
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  runtimeAccessToken?: string
  workspacePath?: string
}

export function TerminalPanel({
  agentDialogBaseUrl,
  agentDialogSessionId,
  runtimeAccessToken,
  workspacePath,
}: TerminalPanelProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const terminalRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const [terminalId, setTerminalId] = useState<string | null>(null)
  const [cwd, setCwd] = useState<string | undefined>(workspacePath)
  const [connectionState, setConnectionState] = useState<"idle" | "connecting" | "connected" | "reconnecting" | "closed" | "failed">("idle")
  const [processStatus, setProcessStatus] = useState<"running" | "exited" | "killed" | "failed" | undefined>()
  const [exitCode, setExitCode] = useState<number | undefined>()
  const [errorMessage, setErrorMessage] = useState<string | undefined>()

  const clear = useCallback(() => {
    terminalRef.current?.clear()
  }, [])

  const close = useCallback(() => {
    socketRef.current?.send(JSON.stringify({ type: "close" }))
    socketRef.current?.close()
    if (agentDialogBaseUrl && agentDialogSessionId && terminalId) {
      void closeTerminalSession({ agentDialogBaseUrl, agentDialogSessionId, terminalId, accessToken: runtimeAccessToken })
    }
    setConnectionState("closed")
  }, [agentDialogBaseUrl, agentDialogSessionId, runtimeAccessToken, terminalId])

  const connect = useCallback(async () => {
    if (!agentDialogBaseUrl || !agentDialogSessionId || !hostRef.current) {
      setConnectionState("failed")
      setErrorMessage("缺少 agent-dialog 连接信息")
      return
    }

    setConnectionState("connecting")
    setErrorMessage(undefined)
    const terminal = terminalRef.current ?? new Terminal({ convertEol: true, scrollback: 5000, fontFamily: "Geist Mono, monospace" })
    const fitAddon = fitAddonRef.current ?? new FitAddon()
    if (!terminalRef.current) {
      terminal.loadAddon(fitAddon)
      terminal.loadAddon(new WebLinksAddon())
      terminal.open(hostRef.current)
      terminalRef.current = terminal
      fitAddonRef.current = fitAddon
    }
    fitAddon.fit()

    const created = await createTerminalSession({
      agentDialogBaseUrl,
      agentDialogSessionId,
      accessToken: runtimeAccessToken,
      input: { cwd: workspacePath, cols: terminal.cols, rows: terminal.rows, shell: "default" },
    })
    setTerminalId(created.terminalId)
    setCwd(created.cwd)
    setProcessStatus(created.status)

    const wsBaseUrl = agentDialogBaseUrl.replace(/^http/, "ws")
    const tokenQuery = runtimeAccessToken ? `?access_token=${encodeURIComponent(runtimeAccessToken)}` : ""
    const socket = new WebSocket(`${wsBaseUrl}${created.webSocketUrl}${tokenQuery}`)
    socketRef.current = socket

    const disposable = terminal.onData((data) => {
      socket.send(JSON.stringify({ type: "input", data }))
    })

    socket.onopen = () => {
      setConnectionState("connected")
      socket.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows }))
    }
    socket.onmessage = (event) => {
      const frame = JSON.parse(String(event.data)) as TerminalServerFrame
      if (frame.type === "ready") {
        setCwd(frame.cwd)
      }
      if (frame.type === "data") {
        terminal.write(frame.data)
      }
      if (frame.type === "status") {
        setProcessStatus(frame.status)
        setExitCode(frame.exitCode)
      }
      if (frame.type === "error") {
        setErrorMessage(frame.message)
      }
      if (frame.type === "closed") {
        setConnectionState("closed")
      }
    }
    socket.onerror = () => {
      setConnectionState("failed")
      setErrorMessage("终端连接失败")
    }
    socket.onclose = () => {
      disposable.dispose()
      setConnectionState((current) => (current === "closed" ? "closed" : "reconnecting"))
    }
  }, [agentDialogBaseUrl, agentDialogSessionId, runtimeAccessToken, workspacePath])

  useEffect(() => {
    void connect()
    return () => {
      socketRef.current?.close()
      terminalRef.current?.dispose()
      terminalRef.current = null
    }
  }, [connect])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const observer = new ResizeObserver(() => {
      const terminal = terminalRef.current
      const fitAddon = fitAddonRef.current
      const socket = socketRef.current
      if (!terminal || !fitAddon || !socket || socket.readyState !== WebSocket.OPEN) return
      fitAddon.fit()
      socket.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows }))
    })
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="workspace-terminal">
      <TerminalStatusBar
        cwd={cwd}
        connectionState={connectionState}
        processStatus={processStatus}
        exitCode={exitCode}
        errorMessage={errorMessage}
        onClear={clear}
        onReconnect={() => void connect()}
        onClose={close}
      />
      <div ref={hostRef} className="workspace-terminal__host" />
    </section>
  )
}
```

- [ ] **Step 5: Add TerminalPanel tests**

Create `apps/web/tests/components/terminal/terminal-panel.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { TerminalPanel } from "@/components/terminal/terminal-panel"

vi.mock("@/lib/api/agent-dialog-client", () => ({
  createTerminalSession: vi.fn().mockResolvedValue({
    terminalId: "term_1",
    cwd: "/workspace/projects/project_1",
    status: "running",
    webSocketUrl: "/v1/sessions/session_1/terminals/term_1/ws",
  }),
  closeTerminalSession: vi.fn().mockResolvedValue(undefined),
}))

class MockWebSocket {
  static OPEN = 1
  readyState = 1
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  send = vi.fn()
  close = vi.fn(() => this.onclose?.())
  constructor() {
    setTimeout(() => this.onopen?.(), 0)
  }
}

Object.assign(globalThis, { WebSocket: MockWebSocket, ResizeObserver: class { observe() {} disconnect() {} } })

describe("TerminalPanel", () => {
  it("renders status bar and close action", async () => {
    render(
      <TerminalPanel
        agentDialogBaseUrl="http://agent-dialog"
        agentDialogSessionId="session_1"
        runtimeAccessToken="token"
        workspacePath="/workspace/projects/project_1"
      />,
    )

    expect(await screen.findByText("/workspace/projects/project_1")).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText("关闭终端"))
    expect(screen.getByText(/closed|reconnecting/)).toBeInTheDocument()
  })

  it("shows a readable error when connection info is missing", async () => {
    render(<TerminalPanel />)
    expect(await screen.findByText(/缺少 agent-dialog 连接信息/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 6: Run focused Web tests**

Run:

```bash
pnpm --dir apps/web test -- terminal-panel
```

Expected: PASS.

---

## Task 5: Wire Terminal Tool Entry and Workspace Tab

**Files:**
- Modify: `apps/web/src/components/tools/workspace-tool-hub.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`

- [ ] **Step 1: Make terminal tool available**

Modify `apps/web/src/components/tools/workspace-tool-hub.tsx` so the terminal definition is available:

```ts
{
  id: "terminal",
  category: "development",
  title: "终端",
  description: "进入 sandbox 命令行，运行脚本、查看日志和验证项目。",
  icon: SquareTerminal,
  status: "available",
  openMode: "tab",
  tabType: "terminal",
}
```

Keep any existing categories and visual style.

- [ ] **Step 2: Add terminal tab type and opener**

Modify `apps/web/src/pages/project-workspace-page.tsx`:

```ts
type WorkspaceTab =
  | { type: "preview"; id: "preview"; title: "预览" }
  | { type: "tool-hub"; id: "tool-hub"; title: "新标签页" }
  | { type: "terminal"; id: "terminal"; title: "终端" }
```

Add an opener:

```ts
function openTerminalTab() {
  setOpenedTabs((current) => upsertSingletonTab(current, { type: "terminal", id: "terminal", title: "终端" }))
  setActiveTabId("terminal")
}
```

Wire `WorkspaceToolHub`:

```tsx
<WorkspaceToolHub
  onOpenTool={(toolId) => {
    if (toolId === "terminal") {
      openTerminalTab()
      return
    }
    openWorkspaceTool(toolId)
  }}
/>
```

- [ ] **Step 3: Render TerminalPanel**

In the active tab render branch:

```tsx
{activeTab?.type === "terminal" ? (
  <TerminalPanel
    agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
    agentDialogSessionId={sessionView?.session.agentDialogSessionId}
    runtimeAccessToken={sessionView?.runtimeAccess.accessToken ?? undefined}
    workspacePath={sessionView?.session.workspacePath}
  />
) : null}
```

If `sessionView.session.workspacePath` does not exist, use `sessionView.sandbox.workspacePath` or the current field that powers the file panel path display.

- [ ] **Step 4: Add workspace page test**

Modify `apps/web/tests/pages/project-workspace-page.test.tsx`:

```tsx
vi.mock("@/components/terminal/terminal-panel", () => ({
  TerminalPanel: () => <div data-testid="terminal-panel">Terminal</div>,
}))
```

Add a test:

```tsx
it("opens terminal tab from the tool hub", async () => {
  render(<ProjectWorkspacePage />)
  await userEvent.click(await screen.findByText("新标签页"))
  await userEvent.click(await screen.findByText("终端"))
  expect(screen.getByTestId("terminal-panel")).toBeInTheDocument()
})
```

Adjust selectors to match existing toolbar/test setup.

- [ ] **Step 5: Run focused Web tests**

Run:

```bash
pnpm --dir apps/web test -- project-workspace-page terminal-panel
```

Expected: PASS.

---

## Task 6: Protocol and Module Docs

**Files:**
- Create: `docs/protocols/workspace-terminal.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/modules/agent-dialog/README.md`
- Modify: `docs/modules/web/README.md`
- Modify: `README.md`

- [ ] **Step 1: Create protocol doc**

Create `docs/protocols/workspace-terminal.md`:

```md
# Workspace Terminal Protocol

日期：2026-05-13

## 边界

- Web 使用 xterm.js 渲染 terminal tab。
- agent-dialog 使用 node-pty 创建和管理 PTY process。
- control-plane 不代理 terminal HTTP/WebSocket。
- terminal process 与 Codex/Claude provider process 分离。
- 第一版每个 agent-dialog session 只允许一个 terminal。

## HTTP API

### 创建 terminal

`POST /v1/sessions/{sessionId}/terminals`

请求：

```json
{
  "cwd": "/workspace/projects/project_xxx",
  "cols": 120,
  "rows": 32,
  "shell": "default"
}
```

响应：

```json
{
  "terminalId": "term_xxx",
  "cwd": "/workspace/projects/project_xxx",
  "status": "running",
  "webSocketUrl": "/v1/sessions/{sessionId}/terminals/{terminalId}/ws"
}
```

### 关闭 terminal

`DELETE /v1/sessions/{sessionId}/terminals/{terminalId}`

## WebSocket Frames

客户端到服务端：

```ts
type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" };
```

服务端到客户端：

```ts
type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: "running" | "exited" | "killed"; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" };
```

## 鉴权

- HTTP 和 WebSocket 都必须校验 runtime token。
- terminalId 必须属于当前 agentDialogSessionId。
- 创建 terminal 时 cwd 必须位于 workspace root 内。
```

- [ ] **Step 2: Register docs**

Add entries:

```md
- `docs/protocols/workspace-terminal.md`：Workspace Terminal 当前协议，记录 terminal HTTP/WebSocket API、PTY 生命周期和鉴权边界。
```

Add README plan entry:

```md
- `docs/superpowers/plans/2026-05-13-workspace-terminal-plan.md`：workspace 终端工具实施计划，覆盖 xterm.js、node-pty、WebSocket、TerminalTab、进程生命周期和协议文档。
```

- [ ] **Step 3: Run documentation scan**

Run:

```bash
rg -n "workspace-terminal|TerminalTab|node-pty|xterm" README.md docs/modules docs/protocols docs/superpowers/specs/2026-05-13-workspace-terminal-design.md
```

Expected: entries exist in README, module docs, protocol docs, and design doc.

---

## Task 7: Full Verification

**Files:** no new files.

- [ ] **Step 1: Run agent-dialog verification**

```bash
pnpm --dir apps/agent-dialog test
```

Expected: PASS.

- [ ] **Step 2: Run Web verification**

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
```

Expected: PASS.

- [ ] **Step 3: Manual smoke**

1. Start `agent-dialog`, `control-plane`, and `web` with the existing dev scripts.
2. Open `http://127.0.0.1:5173`.
3. Open one project workspace.
4. Click `新标签页`.
5. Click `终端`.
6. Confirm `TerminalTab` opens.
7. Run `pwd`; expected output contains workspace root.
8. Run `ls`; expected output contains workspace files.
9. Run `sleep 10`, press `Ctrl+C`; expected process returns to shell prompt.
10. Click `清屏`; expected terminal buffer clears and shell remains usable.
11. Resize the workspace panel; expected terminal stays usable with no visual overflow.
12. Close terminal tab; expected PTY process is closed.
13. Keep Agent Dialog open and send a normal chat message; expected provider flow is not blocked by terminal.

---

## Self-Review Notes

- Spec coverage: covers xterm.js rendering, node-pty backend, WebSocket frames, runtime token boundary, single terminal MVP, resize, clear, close, output buffer, and manual smoke.
- Scope check: multi-terminal, persistent buffer restore, search, AI terminal collaboration, and advanced permission modes are deferred exactly as specified.
- Boundary check: control-plane remains unchanged for terminal streaming; all terminal process work stays in agent-dialog.
- Risk note: `node-pty` requires native build support in the sandbox image. If dependency installation fails in the target image, implementation should add image build notes rather than replacing PTY with simple command execution.

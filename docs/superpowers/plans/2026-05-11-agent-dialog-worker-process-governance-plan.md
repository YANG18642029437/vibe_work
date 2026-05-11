# Agent Dialog Worker / Process Governance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first process governance layer for `agent-dialog`: observable queue state, queued message cancellation, active run timeout, and Web feedback for stuck or queued work.

**Architecture:** Keep governance local to one `DialogProcess`. A focused process queue model tracks queued, active, and last run snapshots; `DialogProcess` emits `queue_changed` and `status` events; routes expose `GET /queue` and queued-run cancellation; Web consumes the queue API and events without involving control-plane.

**Tech Stack:** TypeScript, Fastify 5, Zod, Vitest, React 19, TanStack Query, React Testing Library, JavaScript timers, existing `RuntimeStateStore`.

---

## File Structure

Create:

- `apps/agent-dialog/src/sessions/process-queue-state.ts`：定义 process/run 状态类型、queue snapshot、取消结果和快照序列化。
- `apps/agent-dialog/tests/sessions/process-queue-state.test.ts`：覆盖状态转换、queued snapshot、取消 queued run 和 active run 拒绝取消。
- `apps/web/src/components/chat/process-queue-panel.tsx`：展示 active run、queued count、queued messages 和取消按钮。
- `apps/web/src/components/chat/process-queue-panel.test.tsx`：覆盖 queued 展示、取消事件和 timeout / failed 展示。
- `docs/runbooks/process-queue-smoke.md`：手工验证 queue status、cancel queued message 和 timeout。

Modify:

- `apps/agent-dialog/src/events/agent-event.ts`：加入 `queue_changed` payload 类型。
- `apps/agent-dialog/src/config.ts`：新增 `activeRunTimeoutMs` 配置，环境变量 `AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS`。
- `apps/agent-dialog/src/sessions/message-queue.ts`：增加删除 queued item、查看 snapshot 和长度能力。
- `apps/agent-dialog/src/sessions/runtime-state-store.ts`：扩展 `process-state.json` 快照字段。
- `apps/agent-dialog/src/sessions/dialog-process.ts`：维护 queue snapshot、timeout timer、cancel queued run 和迟到事件丢弃。
- `apps/agent-dialog/src/sessions/session-supervisor.ts`：暴露 queue status 和 cancel queued run。
- `apps/agent-dialog/src/routes/session-routes.ts`：新增 `GET /v1/sessions/:sessionId/queue` 和 `DELETE /v1/sessions/:sessionId/queue/:runId`。
- `apps/agent-dialog/tests/message-queue.test.ts`：覆盖删除 queued item 和 snapshot。
- `apps/agent-dialog/tests/sessions/dialog-process.test.ts`：覆盖 queued status、cancel queued run、timeout 和 restart diagnostics。
- `apps/agent-dialog/tests/session-routes.test.ts`：覆盖 queue API。
- `apps/web/src/lib/api/agent-dialog-client.ts`：新增 queue DTO、`getProcessQueue`、`cancelQueuedRun`。
- `apps/web/src/lib/agent-events/event-types.ts`：新增 `QueueChangedPayload`。
- `apps/web/src/lib/agent-events/event-reducer.ts`：合并 queue 状态。
- `apps/web/src/lib/agent-events/event-reducer.test.ts`：覆盖 `queue_changed`。
- `apps/web/src/components/chat/agent-dialog-panel.tsx`：展示 queue panel，并将 queued cancel 接到 API。
- `apps/web/src/components/chat/agent-dialog-panel.test.tsx`：覆盖队列 UI 集成。
- `docs/protocols/process-queue.md`、`docs/protocols/agent-event.md`、`docs/protocols/session-runtime.md`、`docs/protocols/README.md`、`docs/runbooks/README.md`、`README.md`、`docs/.ai/doc-index.yaml`：同步当前事实和索引。

---

### Task 1: Process Queue State Core

**Files:**
- Create: `apps/agent-dialog/src/sessions/process-queue-state.ts`
- Create: `apps/agent-dialog/tests/sessions/process-queue-state.test.ts`
- Modify: `apps/agent-dialog/src/sessions/message-queue.ts`
- Modify: `apps/agent-dialog/tests/message-queue.test.ts`

- [ ] **Step 1: Write failing queue state tests**

Create `apps/agent-dialog/tests/sessions/process-queue-state.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildQueueSnapshot, cancelQueuedRun, type ProcessQueueItem } from "../../src/sessions/process-queue-state";

function item(runId: string, position: number): ProcessQueueItem {
  return {
    runId,
    messageId: `msg_${runId}`,
    status: "queued",
    queuedAt: `2026-05-11T12:00:0${position}.000Z`,
    position
  };
}

describe("process queue state", () => {
  it("builds a stable queue snapshot", () => {
    const snapshot = buildQueueSnapshot({
      processState: "running",
      activeRun: {
        runId: "run_active",
        messageId: "msg_active",
        status: "running",
        startedAt: "2026-05-11T12:00:00.000Z",
        deadlineAt: "2026-05-11T12:05:00.000Z"
      },
      queuedMessages: [item("run_queued", 0)],
      lastRun: null,
      updatedAt: "2026-05-11T12:00:01.000Z"
    });

    expect(snapshot).toMatchObject({
      processState: "running",
      queuedCount: 1,
      queuedMessages: [{ runId: "run_queued", position: 0 }]
    });
  });

  it("cancels a queued run and compacts positions", () => {
    const result = cancelQueuedRun([item("run_a", 0), item("run_b", 1)], "run_a", null);
    expect(result.cancelled).toBe(true);
    expect(result.queuedMessages).toEqual([{ ...item("run_b", 1), position: 0 }]);
  });

  it("rejects cancellation for active run", () => {
    const result = cancelQueuedRun([], "run_active", {
      runId: "run_active",
      messageId: "msg_active",
      status: "running",
      startedAt: "2026-05-11T12:00:00.000Z"
    });
    expect(result).toEqual({
      cancelled: false,
      reason: "ACTIVE_RUN_REQUIRES_INTERRUPT"
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/process-queue-state.test.ts
```

Expected: FAIL because `process-queue-state.ts` does not exist.

- [ ] **Step 3: Implement process queue state types**

Create `apps/agent-dialog/src/sessions/process-queue-state.ts`:

```ts
export type ProcessState = "idle" | "queued" | "running" | "waiting_approval" | "cancelling" | "failed";
export type RunStatus = "queued" | "running" | "waiting_approval" | "completed" | "interrupted" | "cancelled" | "timeout" | "failed";

export interface ProcessQueueItem {
  runId: string;
  messageId: string;
  status: Extract<RunStatus, "queued">;
  queuedAt: string;
  position: number;
}

export interface ActiveRunSnapshot {
  runId: string;
  messageId: string;
  status: Extract<RunStatus, "running" | "waiting_approval">;
  startedAt: string;
  deadlineAt?: string;
}

export interface LastRunSnapshot {
  runId: string;
  messageId: string;
  status: Exclude<RunStatus, "queued" | "running" | "waiting_approval">;
  finishedAt: string;
  reason?: string;
}

export interface ProcessQueueSnapshot {
  processState: ProcessState;
  activeRun: ActiveRunSnapshot | null;
  queuedCount: number;
  queuedMessages: ProcessQueueItem[];
  lastRun: LastRunSnapshot | null;
  updatedAt: string;
}

export function buildQueueSnapshot(input: Omit<ProcessQueueSnapshot, "queuedCount">): ProcessQueueSnapshot {
  return {
    ...input,
    queuedCount: input.queuedMessages.length,
    queuedMessages: input.queuedMessages.map((message, index) => ({ ...message, position: index }))
  };
}

export function cancelQueuedRun(
  queuedMessages: ProcessQueueItem[],
  runId: string,
  activeRun: ActiveRunSnapshot | null
):
  | { cancelled: true; queuedMessages: ProcessQueueItem[]; cancelledRun: ProcessQueueItem }
  | { cancelled: false; reason: "ACTIVE_RUN_REQUIRES_INTERRUPT" | "RUN_NOT_FOUND" } {
  if (activeRun?.runId === runId) {
    return { cancelled: false, reason: "ACTIVE_RUN_REQUIRES_INTERRUPT" };
  }
  const cancelledRun = queuedMessages.find((message) => message.runId === runId);
  if (!cancelledRun) {
    return { cancelled: false, reason: "RUN_NOT_FOUND" };
  }
  return {
    cancelled: true,
    cancelledRun,
    queuedMessages: queuedMessages
      .filter((message) => message.runId !== runId)
      .map((message, index) => ({ ...message, position: index }))
  };
}
```

- [ ] **Step 4: Extend MessageQueue with inspection and removal**

Update `apps/agent-dialog/src/sessions/message-queue.ts` with:

```ts
size(): number {
  return this.items.length;
}

snapshot(): readonly T[] {
  return [...this.items];
}

remove(predicate: (item: T) => boolean): T | null {
  const index = this.items.findIndex(predicate);
  if (index < 0) {
    return null;
  }
  const [removed] = this.items.splice(index, 1);
  return removed ?? null;
}
```

Add a test in `apps/agent-dialog/tests/message-queue.test.ts`:

```ts
it("removes a queued item before it is consumed", () => {
  const queue = new MessageQueue<{ runId: string }>();
  queue.push({ runId: "run_a" });
  queue.push({ runId: "run_b" });
  expect(queue.remove((item) => item.runId === "run_a")).toEqual({ runId: "run_a" });
  expect(queue.snapshot()).toEqual([{ runId: "run_b" }]);
  expect(queue.size()).toBe(1);
});
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/process-queue-state.test.ts tests/message-queue.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/sessions/process-queue-state.ts apps/agent-dialog/src/sessions/message-queue.ts apps/agent-dialog/tests/sessions/process-queue-state.test.ts apps/agent-dialog/tests/message-queue.test.ts
git commit -m "feat: add process queue state model"
```

### Task 2: Agent Dialog Queue Runtime And Timeout

**Files:**
- Modify: `apps/agent-dialog/src/config.ts`
- Modify: `apps/agent-dialog/src/events/agent-event.ts`
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/tests/config.test.ts`
- Modify: `apps/agent-dialog/tests/sessions/dialog-process.test.ts`

- [ ] **Step 1: Write failing runtime tests**

Add tests to `apps/agent-dialog/tests/sessions/dialog-process.test.ts`:

```ts
it("exposes queued messages while one run is active", async () => {
  const process = createDialogProcess({
    provider: blockingProvider()
  });

  await process.queueMessage({ messageId: "msg_a", input: { text: "first" } });
  await waitFor(() => process.snapshot().processState === "running");
  await process.queueMessage({ messageId: "msg_b", input: { text: "second" } });

  expect(process.getQueueSnapshot()).toMatchObject({
    processState: "running",
    queuedCount: 1,
    queuedMessages: [{ messageId: "msg_b", position: 0 }]
  });
});

it("cancels a queued message before provider starts it", async () => {
  const providerRuns: string[] = [];
  const process = createDialogProcess({
    provider: blockingProvider({ onRun: (input) => providerRuns.push(input.runId) })
  });

  await process.queueMessage({ messageId: "msg_a", input: { text: "first" } });
  await waitFor(() => process.snapshot().processState === "running");
  const queued = await process.queueMessage({ messageId: "msg_b", input: { text: "second" } });

  expect(process.cancelQueuedRun(queued.runId)).toMatchObject({ cancelled: true });
  expect(process.getQueueSnapshot().queuedCount).toBe(0);
  expect(providerRuns).toHaveLength(1);
  expect(process.loadTranscript({ afterSeq: 0, limit: 50 }).events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        type: "turn.completed",
        payload: expect.objectContaining({ status: "cancelled" })
      })
    ])
  );
});

it("marks active run as timeout when the runtime deadline expires", async () => {
  const process = createDialogProcess({
    activeRunTimeoutMs: 10,
    provider: blockingProvider()
  });

  await process.queueMessage({ messageId: "msg_timeout", input: { text: "hang" } });
  await waitFor(() => process.snapshot().processState === "idle");

  expect(process.getQueueSnapshot().lastRun).toMatchObject({
    messageId: "msg_timeout",
    status: "timeout"
  });
});
```

The helper `blockingProvider()` should return a provider whose `run()` waits until `abortSignal` fires.

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts tests/config.test.ts
```

Expected: FAIL because `getQueueSnapshot`, `cancelQueuedRun`, timeout config, and `queue_changed` are not implemented.

- [ ] **Step 3: Add timeout config**

Extend `apps/agent-dialog/src/config.ts`:

```ts
export interface AgentDialogConfig {
  port: number;
  host: string;
  gateway: AgentDialogGatewayConfig;
  activeRunTimeoutMs: number;
}

const activeRunTimeoutMs = parseOptionalInteger(process.env.AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS, 0);
```

Add `expect(config.activeRunTimeoutMs).toBe(0)` and env override coverage in `apps/agent-dialog/tests/config.test.ts`.

- [ ] **Step 4: Add queue_changed event type**

Update `apps/agent-dialog/src/events/agent-event.ts`:

```ts
export interface QueueChangedPayload {
  processState: string;
  activeRunId?: string | null;
  queuedCount: number;
  queuedRunIds: string[];
  updatedAt: string;
}
```

Include `"queue_changed"` in the event type union.

- [ ] **Step 5: Persist extended process state**

Extend `RuntimeStateStore.persistProcessState()` input to accept:

```ts
activeMessageId?: string;
activeStartedAt?: string;
activeDeadlineAt?: string;
queuedCount?: number;
queueUpdatedAt?: string;
lastRun?: LastRunSnapshot | null;
```

Keep existing callers compatible by making new fields optional.

- [ ] **Step 6: Implement queue snapshot and cancellation in DialogProcess**

In `DialogProcess`:

1. Add `queuedMessages: ProcessQueueItem[] = []`.
2. Add `activeRun: ActiveRunSnapshot | null = null`.
3. Add `lastRun: LastRunSnapshot | null = null`.
4. Add `getQueueSnapshot()`.
5. Add `cancelQueuedRun(runId: string)`.
6. Emit `queue_changed` after enqueue, run start, cancellation, completion, failure, timeout and interrupt.

`cancelQueuedRun(runId)` must call `this.queue.remove((item) => item.runId === runId)` and append:

```ts
createEvent({
  sessionId: this.view.agentDialogSessionId,
  runId,
  type: "turn.completed",
  payload: {
    status: "cancelled"
  }
})
```

- [ ] **Step 7: Implement active run timeout**

In `runProvider()`:

1. Create a timeout timer when `activeRunTimeoutMs > 0`.
2. On timeout, mark the run timeout, abort the controller, emit `turn.completed status=timeout`, clear active run, and set state to `idle`.
3. Ignore provider events for timed-out run after the timeout marker has been written.
4. Clear the timer in `finally`.

- [ ] **Step 8: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/sessions/dialog-process.test.ts tests/config.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/agent-dialog/src/config.ts apps/agent-dialog/src/events/agent-event.ts apps/agent-dialog/src/sessions/runtime-state-store.ts apps/agent-dialog/src/sessions/dialog-process.ts apps/agent-dialog/tests/config.test.ts apps/agent-dialog/tests/sessions/dialog-process.test.ts
git commit -m "feat: govern dialog process queue"
```

### Task 3: Queue Browser API

**Files:**
- Modify: `apps/agent-dialog/src/sessions/session-supervisor.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Write failing route tests**

Add tests in `apps/agent-dialog/tests/session-routes.test.ts`:

```ts
it("returns queue status for a session", async () => {
  const app = await buildServer();
  const created = await createTestSession(app);

  const response = await app.inject({
    method: "GET",
    url: `/v1/sessions/${created.agentDialogSessionId}/queue`
  });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    sessionId: created.agentDialogSessionId,
    queuedCount: 0,
    queuedMessages: []
  });
});

it("returns not found when cancelling a missing queued run", async () => {
  const app = await buildServer();
  const created = await createTestSession(app);

  const response = await app.inject({
    method: "DELETE",
    url: `/v1/sessions/${created.agentDialogSessionId}/queue/run_missing`
  });

  expect(response.statusCode).toBe(404);
  expect(response.json()).toMatchObject({
    error: expect.objectContaining({ code: "RUN_NOT_FOUND" })
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
```

Expected: FAIL because queue routes do not exist.

- [ ] **Step 3: Add supervisor methods**

Add to `SessionSupervisor`:

```ts
getQueueStatus(sessionId: string) {
  return this.requireProcess(sessionId).getQueueSnapshot();
}

cancelQueuedRun(sessionId: string, runId: string) {
  return this.requireProcess(sessionId).cancelQueuedRun(runId);
}
```

- [ ] **Step 4: Add queue routes**

Add routes in `apps/agent-dialog/src/routes/session-routes.ts`:

```ts
app.get("/v1/sessions/:sessionId/queue", async (request) => {
  const params = sessionParamsSchema.parse(request.params);
  return {
    sessionId: params.sessionId,
    ...options.supervisor.getQueueStatus(params.sessionId)
  };
});

app.delete("/v1/sessions/:sessionId/queue/:runId", async (request, reply) => {
  const params = queueRunParamsSchema.parse(request.params);
  const result = options.supervisor.cancelQueuedRun(params.sessionId, params.runId);
  if (!result.cancelled && result.reason === "RUN_NOT_FOUND") {
    return reply.code(404).send({ error: { code: "RUN_NOT_FOUND", message: "run not found" } });
  }
  if (!result.cancelled && result.reason === "ACTIVE_RUN_REQUIRES_INTERRUPT") {
    return reply.code(409).send({
      error: { code: "ACTIVE_RUN_REQUIRES_INTERRUPT", message: "active run requires interrupt" }
    });
  }
  return result;
});
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm --dir apps/agent-dialog test -- tests/session-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/agent-dialog/src/sessions/session-supervisor.ts apps/agent-dialog/src/routes/session-routes.ts apps/agent-dialog/tests/session-routes.test.ts
git commit -m "feat: expose process queue routes"
```

### Task 4: Web Queue UI

**Files:**
- Create: `apps/web/src/components/chat/process-queue-panel.tsx`
- Create: `apps/web/src/components/chat/process-queue-panel.test.tsx`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/lib/agent-events/event-types.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/lib/agent-events/event-reducer.test.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [ ] **Step 1: Write failing Web tests**

Create `apps/web/src/components/chat/process-queue-panel.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProcessQueuePanel } from "./process-queue-panel";

describe("ProcessQueuePanel", () => {
  it("shows active and queued runs", () => {
    render(
      <ProcessQueuePanel
        queue={{
          processState: "running",
          activeRun: { runId: "run_a", messageId: "msg_a", status: "running", startedAt: "2026-05-11T12:00:00.000Z" },
          queuedCount: 1,
          queuedMessages: [{ runId: "run_b", messageId: "msg_b", status: "queued", queuedAt: "2026-05-11T12:01:00.000Z", position: 0 }],
          lastRun: null,
          updatedAt: "2026-05-11T12:01:00.000Z"
        }}
        onCancelQueuedRun={vi.fn()}
        updatingRunId={null}
      />
    );

    expect(screen.getByText("运行中")).toBeInTheDocument();
    expect(screen.getByText("排队 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "取消排队 run_b" })).toBeInTheDocument();
  });

  it("calls cancel for queued run", async () => {
    const onCancelQueuedRun = vi.fn();
    render(
      <ProcessQueuePanel
        queue={{
          processState: "running",
          activeRun: null,
          queuedCount: 1,
          queuedMessages: [{ runId: "run_b", messageId: "msg_b", status: "queued", queuedAt: "2026-05-11T12:01:00.000Z", position: 0 }],
          lastRun: null,
          updatedAt: "2026-05-11T12:01:00.000Z"
        }}
        onCancelQueuedRun={onCancelQueuedRun}
        updatingRunId={null}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: "取消排队 run_b" }));
    expect(onCancelQueuedRun).toHaveBeenCalledWith("run_b");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --dir apps/web test src/components/chat/process-queue-panel.test.tsx src/lib/agent-events/event-reducer.test.ts src/components/chat/agent-dialog-panel.test.tsx
```

Expected: FAIL because queue client, reducer state and component do not exist.

- [ ] **Step 3: Add API client types and methods**

In `apps/web/src/lib/api/agent-dialog-client.ts`, add:

```ts
export interface ProcessQueueView {
  processState: string;
  activeRun: null | { runId: string; messageId: string; status: string; startedAt: string; deadlineAt?: string };
  queuedCount: number;
  queuedMessages: Array<{ runId: string; messageId: string; status: "queued"; queuedAt: string; position: number }>;
  lastRun: null | { runId: string; messageId: string; status: string; finishedAt: string; reason?: string };
  updatedAt: string;
}

export async function getProcessQueue(input: AgentDialogSessionRequest): Promise<ProcessQueueView> {
  return request(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/queue`, input);
}

export async function cancelQueuedRun(input: AgentDialogSessionRequest & { runId: string }): Promise<{ cancelled: boolean; runId: string; reason?: string }> {
  return request(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/queue/${input.runId}`, {
    ...input,
    method: "DELETE"
  });
}
```

- [ ] **Step 4: Add queue_changed reducer support**

Extend event state with:

```ts
queue: {
  processState: string;
  activeRunId: string | null;
  queuedCount: number;
  queuedRunIds: string[];
  updatedAt: string | null;
}
```

When `event.type === "queue_changed"`, merge payload into state.

- [ ] **Step 5: Implement ProcessQueuePanel**

Create `apps/web/src/components/chat/process-queue-panel.tsx` with compact UI:

```tsx
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProcessQueueView } from "@/lib/api/agent-dialog-client";

interface ProcessQueuePanelProps {
  queue: ProcessQueueView | null;
  updatingRunId: string | null;
  onCancelQueuedRun: (runId: string) => void;
}

export function ProcessQueuePanel({ queue, updatingRunId, onCancelQueuedRun }: ProcessQueuePanelProps) {
  if (!queue || (queue.queuedCount === 0 && !queue.activeRun && !queue.lastRun)) {
    return null;
  }
  return (
    <div className="border-t px-3 py-2 text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        {queue.activeRun ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        <span>{labelForState(queue.processState)}</span>
        {queue.queuedCount > 0 ? <span>排队 {queue.queuedCount}</span> : null}
      </div>
      {queue.queuedMessages.map((message) => (
        <div key={message.runId} className="mt-2 flex items-center justify-between gap-2">
          <span className="truncate">#{message.position + 1} {message.runId}</span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`取消排队 ${message.runId}`}
            disabled={updatingRunId === message.runId}
            onClick={() => onCancelQueuedRun(message.runId)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
    </div>
  );
}

function labelForState(state: string): string {
  if (state === "running") return "运行中";
  if (state === "waiting_approval") return "等待审批";
  if (state === "cancelling") return "取消中";
  if (state === "failed") return "失败";
  if (state === "queued") return "排队中";
  return "空闲";
}
```

- [ ] **Step 6: Wire AgentDialogPanel**

In `AgentDialogPanel`, load queue with TanStack Query when session is ready, refetch on `queue_changed`, and call `cancelQueuedRun()` from the panel.

- [ ] **Step 7: Run tests to verify they pass**

```bash
pnpm --dir apps/web test src/components/chat/process-queue-panel.test.tsx src/lib/agent-events/event-reducer.test.ts src/components/chat/agent-dialog-panel.test.tsx
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/components/chat/process-queue-panel.tsx apps/web/src/components/chat/process-queue-panel.test.tsx apps/web/src/lib/api/agent-dialog-client.ts apps/web/src/lib/agent-events/event-types.ts apps/web/src/lib/agent-events/event-reducer.ts apps/web/src/lib/agent-events/event-reducer.test.ts apps/web/src/components/chat/agent-dialog-panel.tsx apps/web/src/components/chat/agent-dialog-panel.test.tsx
git commit -m "feat: show process queue state"
```

### Task 5: Docs And Smoke

**Files:**
- Modify: `docs/protocols/process-queue.md`
- Modify: `docs/protocols/agent-event.md`
- Modify: `docs/protocols/session-runtime.md`
- Modify: `docs/protocols/README.md`
- Create: `docs/runbooks/process-queue-smoke.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`
- Modify: `docs/.ai/doc-index.yaml`

- [ ] **Step 1: Update protocol status**

Change `docs/protocols/process-queue.md` from `设计中，待实现` to `当前事实` after Tasks 1-4 pass.

- [ ] **Step 2: Add smoke runbook**

Create `docs/runbooks/process-queue-smoke.md`:

```md
# Process Queue Smoke

日期：2026-05-11  
状态：当前可执行

## 前置条件

- `agent-dialog` 运行在 `http://127.0.0.1:8787`
- `control-plane` 运行在 `http://127.0.0.1:8080`
- Web 运行在 `http://127.0.0.1:5173`

## 验证点

1. 连续发送两条消息，第二条进入排队状态。
2. `GET /v1/sessions/:sessionId/queue` 返回 `queuedCount >= 1`。
3. 取消 queued run 后，队列数量减少。
4. active run 超时后，Web 不再永久显示 Task running。
5. 后续新消息仍可发送。
```

- [ ] **Step 3: Register docs**

Update:

- `docs/protocols/README.md` 增加 `Process Queue` 行。
- `docs/runbooks/README.md` 增加 `process-queue-smoke.md`。
- `README.md` 增加 Phase 5 文档入口。
- `docs/.ai/doc-index.yaml` 增加 spec、protocol、plan 和 runbook 记录。

- [ ] **Step 4: Run full verification**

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

- [ ] **Step 5: Commit**

```bash
git add docs/protocols/process-queue.md docs/protocols/agent-event.md docs/protocols/session-runtime.md docs/protocols/README.md docs/runbooks/process-queue-smoke.md docs/runbooks/README.md README.md docs/.ai/doc-index.yaml
git commit -m "docs: document process queue governance"
```

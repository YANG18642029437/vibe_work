# Agent Dialog History Chunked Transcript Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 agent-dialog 历史 transcript 从单文件全量加载改为 chunk 分片存储和工作台按需分页加载。

**Architecture:** agent-dialog 新增 `ChunkedTranscriptStore` 负责 `.agent-state/history/index.json` 和 `chunks/*.jsonl` 的写入、分页读取与损坏恢复；`RuntimeStateStore` 只保留会话状态职责并委托 history store。Web 首次只加载最新页，SSE 继续追加实时事件，向上滚动时通过 `beforeSeq` 加载更早页；前端用事件缓存按 `seq` 重放，避免旧页被 `lastSeq` 去重逻辑丢弃。

**Tech Stack:** TypeScript、Node fs、Fastify、React、TanStack Query、Vitest、Testing Library。

---

## File Map

- Create: `apps/agent-dialog/src/sessions/chunked-transcript-store.ts`
  - 负责 history 目录初始化、chunk 轮转、事件追加、`backward/forward` 分页读取和 index 损坏恢复。
- Create: `apps/agent-dialog/tests/sessions/chunked-transcript-store.test.ts`
  - 覆盖初始化、写入、按事件数轮转、最新页读取、跨 chunk 读取和 forward 补洞。
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
  - 移除 `transcript-events.jsonl` 初始化、追加和完整读取逻辑，改为委托 `ChunkedTranscriptStore`。
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
  - `loadTranscript()` 接收 `direction/beforeSeq/afterSeq/limit` 并保持 session id 过滤边界。
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
  - `/v1/sessions/:sessionId/transcript` 查询参数改为分页协议。
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`
  - 覆盖 transcript API 默认最新页和 `afterSeq` 补洞。
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - 扩展 transcript 请求和响应类型，支持 `direction/beforeSeq/afterSeq/page`。
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
  - 导出可重放事件列表的 helper，或新增 reducer action 使用排序后的事件重建状态。
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
  - 首次只加载最新页；维护事件缓存、分页状态和 `loadOlderTranscript()`。
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - 顶部滚动触发加载更早历史，保留当前滚动位置，展示轻量加载状态。
- Modify: `docs/protocols/session-runtime.md` 或 `docs/protocols/session-metadata.md`
  - 补充 chunked transcript 当前协议。
- Modify: `README.md`
  - 登记实施计划。

## Task 1: ChunkedTranscriptStore

**Files:**
- Create: `apps/agent-dialog/src/sessions/chunked-transcript-store.ts`
- Create: `apps/agent-dialog/tests/sessions/chunked-transcript-store.test.ts`

- [x] **Step 1: Write failing store tests**

Create `apps/agent-dialog/tests/sessions/chunked-transcript-store.test.ts` with these cases:

```ts
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createEvent } from "../../src/events/agent-event";
import { ChunkedTranscriptStore } from "../../src/sessions/chunked-transcript-store";

function tempStateRoot() {
  return mkdtempSync(join(tmpdir(), "vibe-work-history-store-"));
}

function event(seq: number) {
  return {
    ...createEvent({
      sessionId: "adlg_history",
      runId: "run_history",
      type: "message.created",
      payload: {
        role: seq % 2 === 0 ? "assistant" : "user",
        text: `message ${seq}`
      }
    }),
    seq
  };
}

describe("ChunkedTranscriptStore", () => {
  it("initializes history index and first chunk", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot);

    store.initialize();

    const index = JSON.parse(readFileSync(join(stateRoot, "history", "index.json"), "utf8"));
    expect(index).toMatchObject({
      schemaVersion: 1,
      currentChunkId: "000001",
      latestSeq: 0
    });
    expect(index.chunks).toHaveLength(1);
    expect(readFileSync(join(stateRoot, "history", "chunks", "000001.jsonl"), "utf8")).toBe("");
    rmSync(stateRoot, { recursive: true, force: true });
  });

  it("rotates chunks by event count and reads latest page backward", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 3, maxBytesPerChunk: 1024 * 1024 });
    for (let seq = 1; seq <= 8; seq += 1) {
      store.append(event(seq));
    }

    const latest = store.load({ direction: "backward", limit: 4 });

    expect(latest.events.map((item) => item.seq)).toEqual([5, 6, 7, 8]);
    expect(latest.latestSeq).toBe(8);
    expect(latest.page).toMatchObject({
      fromSeq: 5,
      toSeq: 8,
      hasMoreBefore: true,
      hasMoreAfter: false
    });
    rmSync(stateRoot, { recursive: true, force: true });
  });

  it("loads older pages across chunk boundaries", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 3, maxBytesPerChunk: 1024 * 1024 });
    for (let seq = 1; seq <= 8; seq += 1) {
      store.append(event(seq));
    }

    const older = store.load({ direction: "backward", beforeSeq: 5, limit: 4 });

    expect(older.events.map((item) => item.seq)).toEqual([1, 2, 3, 4]);
    expect(older.page.hasMoreBefore).toBe(false);
    expect(older.page.hasMoreAfter).toBe(true);
    rmSync(stateRoot, { recursive: true, force: true });
  });

  it("loads forward events after a known seq", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 3, maxBytesPerChunk: 1024 * 1024 });
    for (let seq = 1; seq <= 8; seq += 1) {
      store.append(event(seq));
    }

    const forward = store.load({ direction: "forward", afterSeq: 6, limit: 10 });

    expect(forward.events.map((item) => item.seq)).toEqual([7, 8]);
    expect(forward.page.hasMoreAfter).toBe(false);
    rmSync(stateRoot, { recursive: true, force: true });
  });
});
```

- [x] **Step 2: Run tests to verify they fail**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/sessions/chunked-transcript-store.test.ts
```

Expected: fail because `ChunkedTranscriptStore` does not exist.

- [x] **Step 3: Implement `ChunkedTranscriptStore`**

Create `apps/agent-dialog/src/sessions/chunked-transcript-store.ts` with:

```ts
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentEventEnvelope } from "../events/agent-event";

const SCHEMA_VERSION = 1;
const DEFAULT_MAX_EVENTS_PER_CHUNK = 1000;
const DEFAULT_MAX_BYTES_PER_CHUNK = 2 * 1024 * 1024;
const DEFAULT_PAGE_SIZE = 80;
const MAX_PAGE_SIZE = 200;

export interface TranscriptChunkRecord {
  id: string;
  path: string;
  fromSeq: number | null;
  toSeq: number | null;
  eventCount: number;
  byteSize: number;
  createdAt: string;
  updatedAt: string;
}

export interface TranscriptHistoryIndex {
  schemaVersion: number;
  currentChunkId: string;
  latestSeq: number;
  chunks: TranscriptChunkRecord[];
}

export interface LoadTranscriptPageInput {
  direction?: "backward" | "forward";
  beforeSeq?: number;
  afterSeq?: number;
  limit?: number;
  sessionId?: string;
}

export interface LoadTranscriptPageOutput {
  events: AgentEventEnvelope[];
  latestSeq: number;
  hasMore: boolean;
  page: {
    fromSeq: number | null;
    toSeq: number | null;
    prevCursor: string | null;
    nextCursor: string | null;
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
  };
}

export class ChunkedTranscriptStore {
  private readonly historyRoot: string;
  private readonly chunksRoot: string;
  private readonly indexPath: string;

  constructor(
    private readonly stateRoot: string,
    private readonly options: { maxEventsPerChunk?: number; maxBytesPerChunk?: number } = {}
  ) {
    this.historyRoot = join(stateRoot, "history");
    this.chunksRoot = join(this.historyRoot, "chunks");
    this.indexPath = join(this.historyRoot, "index.json");
  }

  initialize(): TranscriptHistoryIndex {
    mkdirSync(this.chunksRoot, { recursive: true });
    if (existsSync(this.indexPath)) {
      return this.readIndex();
    }
    const first = this.createChunkRecord("000001");
    writeFileSync(this.chunkAbsolutePath(first), "", "utf8");
    const index: TranscriptHistoryIndex = {
      schemaVersion: SCHEMA_VERSION,
      currentChunkId: first.id,
      latestSeq: 0,
      chunks: [first]
    };
    this.writeIndex(index);
    return index;
  }

  append(event: AgentEventEnvelope): void {
    if (event.type === "heartbeat") {
      return;
    }
    const index = this.initialize();
    let chunk = index.chunks.find((item) => item.id === index.currentChunkId) ?? index.chunks[index.chunks.length - 1];
    if (!chunk || this.shouldRotate(chunk)) {
      chunk = this.createChunkRecord(nextChunkId(index.chunks));
      writeFileSync(this.chunkAbsolutePath(chunk), "", "utf8");
      index.chunks.push(chunk);
      index.currentChunkId = chunk.id;
    }

    const line = `${JSON.stringify(event)}\n`;
    appendFileSync(this.chunkAbsolutePath(chunk), line, "utf8");
    const now = new Date().toISOString();
    chunk.fromSeq = chunk.fromSeq === null ? event.seq : Math.min(chunk.fromSeq, event.seq);
    chunk.toSeq = chunk.toSeq === null ? event.seq : Math.max(chunk.toSeq, event.seq);
    chunk.eventCount += 1;
    chunk.byteSize = statSync(this.chunkAbsolutePath(chunk)).size;
    chunk.updatedAt = now;
    index.latestSeq = Math.max(index.latestSeq, event.seq);
    this.writeIndex(index);
  }

  load(input: LoadTranscriptPageInput = {}): LoadTranscriptPageOutput {
    const index = this.initialize();
    const limit = Math.max(1, Math.min(input.limit ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE));
    const direction = input.direction ?? "backward";
    const allEvents = index.chunks.flatMap((chunk) => this.readChunk(chunk));
    const sessionEvents = input.sessionId
      ? allEvents.filter((event) => event.sessionId === input.sessionId)
      : allEvents;
    const sorted = sessionEvents.sort((left, right) => left.seq - right.seq);
    const filtered =
      direction === "forward"
        ? sorted.filter((event) => event.seq > (input.afterSeq ?? 0)).slice(0, limit)
        : sorted.filter((event) => input.beforeSeq === undefined || event.seq < input.beforeSeq).slice(-limit);

    const fromSeq = filtered[0]?.seq ?? null;
    const toSeq = filtered[filtered.length - 1]?.seq ?? null;
    const hasMoreBefore = fromSeq === null ? false : sorted.some((event) => event.seq < fromSeq);
    const hasMoreAfter = toSeq === null ? false : sorted.some((event) => event.seq > toSeq);
    return {
      events: filtered,
      latestSeq: index.latestSeq,
      hasMore: direction === "backward" ? hasMoreBefore : hasMoreAfter,
      page: {
        fromSeq,
        toSeq,
        prevCursor: fromSeq === null || !hasMoreBefore ? null : `beforeSeq=${fromSeq}`,
        nextCursor: toSeq === null || !hasMoreAfter ? null : `afterSeq=${toSeq}`,
        hasMoreBefore,
        hasMoreAfter
      }
    };
  }

  private shouldRotate(chunk: TranscriptChunkRecord): boolean {
    return (
      chunk.eventCount >= (this.options.maxEventsPerChunk ?? DEFAULT_MAX_EVENTS_PER_CHUNK) ||
      chunk.byteSize >= (this.options.maxBytesPerChunk ?? DEFAULT_MAX_BYTES_PER_CHUNK)
    );
  }

  private createChunkRecord(id: string): TranscriptChunkRecord {
    const now = new Date().toISOString();
    return {
      id,
      path: `history/chunks/${id}.jsonl`,
      fromSeq: null,
      toSeq: null,
      eventCount: 0,
      byteSize: 0,
      createdAt: now,
      updatedAt: now
    };
  }

  private readIndex(): TranscriptHistoryIndex {
    try {
      const parsed = JSON.parse(readFileSync(this.indexPath, "utf8")) as Partial<TranscriptHistoryIndex>;
      if (!Array.isArray(parsed.chunks) || typeof parsed.currentChunkId !== "string") {
        throw new Error("invalid history index");
      }
      return {
        schemaVersion: SCHEMA_VERSION,
        currentChunkId: parsed.currentChunkId,
        latestSeq: typeof parsed.latestSeq === "number" ? parsed.latestSeq : 0,
        chunks: parsed.chunks.filter(isChunkRecord)
      };
    } catch {
      if (existsSync(this.indexPath)) {
        renameSync(this.indexPath, `${this.indexPath}.corrupt.${Date.now()}`);
      }
      const first = this.createChunkRecord("000001");
      writeFileSync(this.chunkAbsolutePath(first), "", "utf8");
      const index: TranscriptHistoryIndex = {
        schemaVersion: SCHEMA_VERSION,
        currentChunkId: first.id,
        latestSeq: 0,
        chunks: [first]
      };
      this.writeIndex(index);
      return index;
    }
  }

  private readChunk(chunk: TranscriptChunkRecord): AgentEventEnvelope[] {
    try {
      const raw = readFileSync(this.chunkAbsolutePath(chunk), "utf8");
      if (!raw.trim()) {
        return [];
      }
      return raw
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as AgentEventEnvelope);
    } catch {
      return [];
    }
  }

  private writeIndex(index: TranscriptHistoryIndex): void {
    mkdirSync(this.chunksRoot, { recursive: true });
    const tempPath = `${this.indexPath}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");
    renameSync(tempPath, this.indexPath);
  }

  private chunkAbsolutePath(chunk: TranscriptChunkRecord) {
    return join(this.stateRoot, chunk.path);
  }
}

function nextChunkId(chunks: TranscriptChunkRecord[]) {
  const max = chunks.reduce((current, chunk) => Math.max(current, Number.parseInt(chunk.id, 10) || 0), 0);
  return String(max + 1).padStart(6, "0");
}

function isChunkRecord(value: unknown): value is TranscriptChunkRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Partial<TranscriptChunkRecord>;
  return typeof record.id === "string" && typeof record.path === "string";
}
```

- [x] **Step 4: Run store tests**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/sessions/chunked-transcript-store.test.ts
```

Expected: all tests pass.

## Task 2: RuntimeStateStore Integration

**Files:**
- Modify: `apps/agent-dialog/src/sessions/runtime-state-store.ts`
- Test: `apps/agent-dialog/tests/sessions/chunked-transcript-store.test.ts`

- [x] **Step 1: Update `RuntimeStateStore` transcript types**

Change `TranscriptInput` and `TranscriptOutput` in `runtime-state-store.ts` to:

```ts
interface TranscriptInput {
  direction?: "backward" | "forward";
  beforeSeq?: number;
  afterSeq?: number;
  limit?: number;
  sessionId?: string;
}

interface TranscriptOutput {
  events: AgentEventEnvelope[];
  latestSeq: number;
  hasMore: boolean;
  page: {
    fromSeq: number | null;
    toSeq: number | null;
    prevCursor: string | null;
    nextCursor: string | null;
    hasMoreBefore: boolean;
    hasMoreAfter: boolean;
  };
}
```

- [x] **Step 2: Replace transcript file operations with `ChunkedTranscriptStore`**

In `runtime-state-store.ts`, import the new store:

```ts
import { ChunkedTranscriptStore } from "./chunked-transcript-store";
```

Then make these concrete changes:

```ts
if (!existsSync(this.pathOf("transcript-index.json"))) {
  this.writeJson("transcript-index.json", withTimestamp({ items: [] as unknown[] }));
}
if (!existsSync(this.pathOf("transcript-events.jsonl"))) {
  writeFileSync(this.pathOf("transcript-events.jsonl"), "", "utf8");
}
```

becomes:

```ts
new ChunkedTranscriptStore(this.stateRoot).initialize();
```

and:

```ts
appendFileSync(this.pathOf("transcript-events.jsonl"), `${JSON.stringify(event)}\n`, "utf8");
```

becomes:

```ts
new ChunkedTranscriptStore(this.stateRoot).append(event);
```

and `loadTranscript()` becomes:

```ts
loadTranscript(input: TranscriptInput = {}): TranscriptOutput {
  return new ChunkedTranscriptStore(this.stateRoot).load(input);
}
```

Remove the private `readTranscriptFile()` method after it becomes unused.

- [x] **Step 3: Run agent-dialog typecheck and store tests**

Run:

```bash
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/agent-dialog test tests/sessions/chunked-transcript-store.test.ts
```

Expected: both pass.

## Task 3: Transcript Route Pagination

**Files:**
- Modify: `apps/agent-dialog/src/sessions/dialog-process.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Modify: `apps/agent-dialog/tests/session-routes.test.ts`

- [x] **Step 1: Update `DialogProcess.loadTranscript()` signature**

Change it to accept the new paging fields:

```ts
loadTranscript(input: { direction?: "backward" | "forward"; beforeSeq?: number; afterSeq?: number; limit?: number }) {
  const transcript = this.stateStore.loadTranscript({
    ...input,
    sessionId: this.view.agentDialogSessionId
  });
  return {
    sessionId: this.view.agentDialogSessionId,
    ...transcript
  };
}
```

- [x] **Step 2: Update route query schema**

In `session-routes.ts`, change transcript query parsing to:

```ts
const query = z.object({
  direction: z.enum(["backward", "forward"]).default("backward"),
  beforeSeq: z.coerce.number().optional(),
  afterSeq: z.coerce.number().optional(),
  limit: z.coerce.number().min(1).max(200).default(80)
}).parse(request.query);
```

- [x] **Step 3: Add route tests**

Append a test to `apps/agent-dialog/tests/session-routes.test.ts` that creates a fake session, sends messages, and checks:

```ts
const latestResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${created.agentDialogSessionId}/transcript?direction=backward&limit=2`
});
expect(latestResponse.statusCode).toBe(200);
expect(latestResponse.json()).toMatchObject({
  sessionId: created.agentDialogSessionId,
  page: expect.objectContaining({
    hasMoreBefore: expect.any(Boolean),
    hasMoreAfter: false
  })
});
expect(latestResponse.json().events.length).toBeLessThanOrEqual(2);

const latestSeq = latestResponse.json().latestSeq;
const forwardResponse = await app.inject({
  method: "GET",
  url: `/v1/sessions/${created.agentDialogSessionId}/transcript?direction=forward&afterSeq=${latestSeq}&limit=2`
});
expect(forwardResponse.statusCode).toBe(200);
expect(forwardResponse.json()).toMatchObject({
  events: [],
  page: expect.objectContaining({
    hasMoreAfter: false
  })
});
```

- [x] **Step 4: Run route tests**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/session-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: both pass.

## Task 4: Web API Types

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Test: `apps/web/tests/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: Extend transcript request and response types**

Update `AgentTranscript` shape to include:

```ts
export interface AgentTranscriptPage {
  fromSeq: number | null
  toSeq: number | null
  prevCursor: string | null
  nextCursor: string | null
  hasMoreBefore: boolean
  hasMoreAfter: boolean
}

export interface AgentTranscript {
  sessionId: string
  events: AgentEventEnvelope[]
  latestSeq: number
  hasMore: boolean
  page?: AgentTranscriptPage
}
```

Update `loadAgentTranscript()` input to:

```ts
export async function loadAgentTranscript(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  direction?: "backward" | "forward"
  beforeSeq?: number
  afterSeq?: number
  limit?: number
  accessToken?: string
}): Promise<AgentTranscript>
```

Set query params only when defined:

```ts
if (input.direction !== undefined) url.searchParams.set("direction", input.direction)
if (input.beforeSeq !== undefined) url.searchParams.set("beforeSeq", String(input.beforeSeq))
if (input.afterSeq !== undefined) url.searchParams.set("afterSeq", String(input.afterSeq))
if (input.limit !== undefined) url.searchParams.set("limit", String(input.limit))
```

- [x] **Step 2: Run web typecheck**

Run:

```bash
pnpm --dir apps/web typecheck
```

Expected: pass after hook changes in the next task, or fail only where `loadAgentTranscript()` callers need new fields.

## Task 5: Event Cache And Lazy Transcript Loading

**Files:**
- Modify: `apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`

- [x] **Step 1: Add replay helper**

In `event-reducer.ts`, export:

```ts
export function reduceAgentEvents(events: AgentEventEnvelope[]): SessionRuntimeState {
  return events
    .slice()
    .sort((left, right) => left.seq - right.seq)
    .reduce((state, event) => reduceAgentEvent(state, event), initialSessionRuntimeState)
}
```

- [x] **Step 2: Change stream hook return type**

In `use-agent-session-stream.ts`, return `{ state, loadOlderTranscript, history }` instead of only state:

```ts
interface TranscriptHistoryState {
  loadingInitial: boolean
  loadingOlder: boolean
  hasMoreBefore: boolean
  errorMessage?: string
}
```

Keep a compatibility name in `ProjectWorkspacePage`:

```ts
const runtimeStream = useAgentSessionStream(sessionQuery.data)
const runtimeState = runtimeStream.state
```

Then pass `runtimeStream` or `loadOlderTranscript/history` to `AgentDialogPanel`.

- [x] **Step 3: Replace full preload loop**

In `use-agent-session-stream.ts`, replace the current `while (!disposed)` transcript preload with:

```ts
const eventsBySeq = new Map<number, AgentEventEnvelope>()
let latestSeq = 0
let beforeSeq: number | undefined
let hasMoreBefore = false

function mergeEvents(events: AgentEventEnvelope[]) {
  for (const event of events) {
    if (event.sessionId && event.sessionId !== expectedSessionId) {
      continue
    }
    eventsBySeq.set(event.seq, event)
    latestSeq = Math.max(latestSeq, event.seq ?? 0)
  }
  dispatch({ type: "replace_events", events: Array.from(eventsBySeq.values()) })
}

const loadInitialTranscript = async () => {
  const chunk = await loadAgentTranscript({
    agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionView.session.agentDialogSessionId,
    accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    direction: "backward",
    limit: 80,
  })
  mergeEvents(chunk.events)
  beforeSeq = chunk.page?.fromSeq ?? undefined
  hasMoreBefore = chunk.page?.hasMoreBefore ?? false
}
```

Add reducer action:

```ts
| { type: "replace_events"; events: Parameters<typeof reduceAgentEvents>[0] }
```

and reducer case:

```ts
case "replace_events":
  return reduceAgentEvents(action.events)
```

- [x] **Step 4: Implement older page loader**

Expose `loadOlderTranscript()` from the hook:

```ts
const loadOlderTranscript = useCallback(async () => {
  if (!sessionView || loadingOlderRef.current || !hasMoreBeforeRef.current || beforeSeqRef.current === undefined) {
    return
  }
  loadingOlderRef.current = true
  try {
    const chunk = await loadAgentTranscript({
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      direction: "backward",
      beforeSeq: beforeSeqRef.current,
      limit: 80,
    })
    mergeEvents(chunk.events)
    beforeSeqRef.current = chunk.page?.fromSeq ?? beforeSeqRef.current
    hasMoreBeforeRef.current = chunk.page?.hasMoreBefore ?? false
  } finally {
    loadingOlderRef.current = false
  }
}, [sessionView])
```

Use React state mirrors for `loadingOlder` and `hasMoreBefore` so the panel can render a small loading row.

- [x] **Step 5: Change replay gap sync**

On `replay_gap`, call forward loading only:

```ts
const syncForwardTranscript = async () => {
  const chunk = await loadAgentTranscript({
    agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionView.session.agentDialogSessionId,
    accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    direction: "forward",
    afterSeq: latestSeq,
    limit: 200,
  })
  mergeEvents(chunk.events)
}
```

- [x] **Step 6: Trigger older loading from scroll top**

In `AgentDialogPanel`, add props:

```ts
historyLoadingOlder?: boolean
historyHasMoreBefore?: boolean
onLoadOlderHistory?: () => Promise<void> | void
```

Extend the scroll listener:

```ts
if (viewport.scrollTop <= 48 && historyHasMoreBefore && !historyLoadingOlder) {
  const previousHeight = viewport.scrollHeight
  void Promise.resolve(onLoadOlderHistory?.()).finally(() => {
    window.requestAnimationFrame(() => {
      viewport.scrollTop = viewport.scrollHeight - previousHeight + viewport.scrollTop
    })
  })
}
```

Render a compact loading row above messages:

```tsx
{historyLoadingOlder ? (
  <div className="text-center text-xs text-muted-foreground">正在加载更早记录</div>
) : null}
```

- [x] **Step 7: Run web checks**

Run:

```bash
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web test tests/components/chat/agent-dialog-panel.test.tsx
```

Expected: all pass.

## Task 6: Protocol Docs And Final Verification

**Files:**
- Modify: `docs/protocols/session-runtime.md`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/2026-05-20-agent-dialog-history-chunked-transcript-plan.md`

- [x] **Step 1: Document current protocol**

Add a “Chunked Transcript” section to `docs/protocols/session-runtime.md` with:

```md
## Chunked Transcript

`agent-dialog` stores transcript events under `.agent-state/history/`.

`GET /v1/sessions/:sessionId/transcript` supports:

| 参数 | 默认 | 说明 |
|---|---:|---|
| `direction` | `backward` | `backward` 读取更早历史，`forward` 读取更新事件 |
| `beforeSeq` | 无 | 读取小于该 seq 的旧事件 |
| `afterSeq` | 无 | 读取大于该 seq 的新事件 |
| `limit` | `80` | 最大 `200` |
```

- [x] **Step 2: Run full relevant checks**

Run:

```bash
pnpm --dir apps/agent-dialog test tests/sessions/chunked-transcript-store.test.ts tests/session-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test tests/components/chat/agent-dialog-panel.test.tsx
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
git diff --check
```

Expected: all pass.

- [ ] **Step 3: Manual smoke**

Start services with existing local fake scripts, then verify:

```bash
curl "http://127.0.0.1:8787/v1/sessions/<sessionId>/transcript?direction=backward&limit=80"
```

Expected:

1. Response contains `page.hasMoreBefore`.
2. `.agent-state/history/index.json` exists.
3. `.agent-state/transcript-events.jsonl` is not created for a new workspace.
4. Opening the Web workbench does not trigger repeated transcript requests until history is exhausted.

Partial execution note (2026-05-20): started a temporary `agent-dialog` on `127.0.0.1:18787`, created a fake-provider session, sent one message, and verified the paged transcript response plus the new/old history files. Chrome/Web request-count smoke was not run in this pass.

- [ ] **Step 4: Commit**

```bash
git add apps/agent-dialog apps/web docs README.md
git commit -m "Chunk agent dialog transcript history"
```

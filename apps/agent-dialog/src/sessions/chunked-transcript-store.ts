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
    const migrated = this.migrateLegacyTranscript();
    if (migrated) {
      return migrated;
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
    const chunks = [...index.chunks].sort(compareChunks);
    const events =
      input.direction === "forward"
        ? this.loadForward(chunks, input.afterSeq ?? 0, limit, input.sessionId)
        : this.expandBackwardPageEdges(
            chunks,
            this.loadBackward(chunks, input.beforeSeq, limit, input.sessionId),
            input.sessionId
          );

    const fromSeq = events[0]?.seq ?? null;
    const toSeq = events[events.length - 1]?.seq ?? null;
    const hasMoreBefore = fromSeq === null ? false : this.hasEventBefore(chunks, fromSeq, input.sessionId);
    const hasMoreAfter = toSeq === null ? false : this.hasEventAfter(chunks, toSeq, input.sessionId);
    return {
      events,
      latestSeq: index.latestSeq,
      hasMore: input.direction === "forward" ? hasMoreAfter : hasMoreBefore,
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

  private loadBackward(
    chunks: TranscriptChunkRecord[],
    beforeSeq: number | undefined,
    limit: number,
    sessionId: string | undefined
  ): AgentEventEnvelope[] {
    const selected: AgentEventEnvelope[] = [];
    for (let index = chunks.length - 1; index >= 0; index -= 1) {
      const chunk = chunks[index];
      if (!chunk || chunk.eventCount === 0) {
        continue;
      }
      if (beforeSeq !== undefined && chunk.fromSeq !== null && chunk.fromSeq >= beforeSeq) {
        continue;
      }
      const events = this.readChunk(chunk)
        .filter((event) => (sessionId ? event.sessionId === sessionId : true))
        .filter((event) => beforeSeq === undefined || event.seq < beforeSeq)
        .sort((left, right) => right.seq - left.seq);
      for (const event of events) {
        selected.push(event);
        if (selected.length >= limit) {
          return selected.sort(compareEvents);
        }
      }
    }
    return selected.sort(compareEvents);
  }

  private loadForward(
    chunks: TranscriptChunkRecord[],
    afterSeq: number,
    limit: number,
    sessionId: string | undefined
  ): AgentEventEnvelope[] {
    const selected: AgentEventEnvelope[] = [];
    for (const chunk of chunks) {
      if (chunk.eventCount === 0 || (chunk.toSeq !== null && chunk.toSeq <= afterSeq)) {
        continue;
      }
      const events = this.readChunk(chunk)
        .filter((event) => (sessionId ? event.sessionId === sessionId : true))
        .filter((event) => event.seq > afterSeq)
        .sort(compareEvents);
      for (const event of events) {
        selected.push(event);
        if (selected.length >= limit) {
          return selected;
        }
      }
    }
    return selected;
  }

  private hasEventBefore(chunks: TranscriptChunkRecord[], seq: number, sessionId: string | undefined): boolean {
    for (const chunk of chunks) {
      if (chunk.eventCount === 0 || (chunk.fromSeq !== null && chunk.fromSeq >= seq)) {
        continue;
      }
      if (!sessionId) {
        return true;
      }
      if (this.readChunk(chunk).some((event) => event.sessionId === sessionId && event.seq < seq)) {
        return true;
      }
    }
    return false;
  }

  private hasEventAfter(chunks: TranscriptChunkRecord[], seq: number, sessionId: string | undefined): boolean {
    for (let index = chunks.length - 1; index >= 0; index -= 1) {
      const chunk = chunks[index];
      if (!chunk || chunk.eventCount === 0 || (chunk.toSeq !== null && chunk.toSeq <= seq)) {
        continue;
      }
      if (!sessionId) {
        return true;
      }
      if (this.readChunk(chunk).some((event) => event.sessionId === sessionId && event.seq > seq)) {
        return true;
      }
    }
    return false;
  }

  private expandBackwardPageEdges(
    chunks: TranscriptChunkRecord[],
    events: AgentEventEnvelope[],
    sessionId: string | undefined
  ): AgentEventEnvelope[] {
    if (events.length === 0) {
      return events;
    }
    const edgeRunIds = new Set<string>();
    const firstRunId = events[0]?.runId;
    const lastRunId = events[events.length - 1]?.runId;
    if (firstRunId) {
      edgeRunIds.add(firstRunId);
    }
    if (lastRunId) {
      edgeRunIds.add(lastRunId);
    }
    if (edgeRunIds.size === 0) {
      return events;
    }

    const bySeq = new Map(events.map((event) => [event.seq, event] as const));
    for (const chunk of chunks) {
      for (const event of this.readChunk(chunk)) {
        if (sessionId && event.sessionId !== sessionId) {
          continue;
        }
        if (event.runId && edgeRunIds.has(event.runId)) {
          bySeq.set(event.seq, event);
        }
      }
    }
    return Array.from(bySeq.values()).sort(compareEvents);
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

  private migrateLegacyTranscript(): TranscriptHistoryIndex | null {
    const legacyPath = join(this.stateRoot, "transcript-events.jsonl");
    if (!existsSync(legacyPath)) {
      return null;
    }

    const index: TranscriptHistoryIndex = {
      schemaVersion: SCHEMA_VERSION,
      currentChunkId: "000001",
      latestSeq: 0,
      chunks: []
    };
    let chunk = this.createChunkRecord("000001");
    writeFileSync(this.chunkAbsolutePath(chunk), "", "utf8");
    index.chunks.push(chunk);

    for (const event of this.readEventsFromFile(legacyPath)) {
      if (event.type === "heartbeat") {
        continue;
      }
      if (this.shouldRotate(chunk) && chunk.eventCount > 0) {
        chunk = this.createChunkRecord(nextChunkId(index.chunks));
        writeFileSync(this.chunkAbsolutePath(chunk), "", "utf8");
        index.chunks.push(chunk);
        index.currentChunkId = chunk.id;
      }
      this.appendEventToChunk(index, chunk, event);
    }

    if (index.chunks.length === 0) {
      chunk = this.createChunkRecord("000001");
      writeFileSync(this.chunkAbsolutePath(chunk), "", "utf8");
      index.chunks.push(chunk);
      index.currentChunkId = chunk.id;
    }
    this.writeIndex(index);
    return index;
  }

  private readIndex(): TranscriptHistoryIndex {
    try {
      const parsed = JSON.parse(readFileSync(this.indexPath, "utf8")) as Partial<TranscriptHistoryIndex>;
      if (!Array.isArray(parsed.chunks) || typeof parsed.currentChunkId !== "string") {
        throw new Error("invalid history index");
      }
      const chunks = parsed.chunks.filter(isChunkRecord).sort(compareChunks);
      if (chunks.length === 0) {
        throw new Error("empty history index");
      }
      return {
        schemaVersion: SCHEMA_VERSION,
        currentChunkId: parsed.currentChunkId,
        latestSeq: typeof parsed.latestSeq === "number" ? parsed.latestSeq : 0,
        chunks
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
    return this.readEventsFromFile(this.chunkAbsolutePath(chunk));
  }

  private readEventsFromFile(filePath: string): AgentEventEnvelope[] {
    try {
      const raw = readFileSync(filePath, "utf8");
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

  private appendEventToChunk(index: TranscriptHistoryIndex, chunk: TranscriptChunkRecord, event: AgentEventEnvelope): void {
    appendFileSync(this.chunkAbsolutePath(chunk), `${JSON.stringify(event)}\n`, "utf8");
    const now = new Date().toISOString();
    chunk.fromSeq = chunk.fromSeq === null ? event.seq : Math.min(chunk.fromSeq, event.seq);
    chunk.toSeq = chunk.toSeq === null ? event.seq : Math.max(chunk.toSeq, event.seq);
    chunk.eventCount += 1;
    chunk.byteSize = statSync(this.chunkAbsolutePath(chunk)).size;
    chunk.updatedAt = now;
    index.latestSeq = Math.max(index.latestSeq, event.seq);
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

function compareChunks(left: TranscriptChunkRecord, right: TranscriptChunkRecord) {
  return Number.parseInt(left.id, 10) - Number.parseInt(right.id, 10);
}

function compareEvents(left: AgentEventEnvelope, right: AgentEventEnvelope) {
  return left.seq - right.seq;
}

function isChunkRecord(value: unknown): value is TranscriptChunkRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Partial<TranscriptChunkRecord>;
  return (
    typeof record.id === "string" &&
    typeof record.path === "string" &&
    typeof record.eventCount === "number" &&
    typeof record.byteSize === "number"
  );
}

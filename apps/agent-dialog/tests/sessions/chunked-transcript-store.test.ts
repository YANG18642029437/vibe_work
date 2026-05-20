import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createEvent } from "../../src/events/agent-event";
import { ChunkedTranscriptStore } from "../../src/sessions/chunked-transcript-store";

function tempStateRoot() {
  return mkdtempSync(join(tmpdir(), "vibe-work-history-store-"));
}

function event(seq: number, sessionId = "adlg_history") {
  return {
    ...createEvent({
      sessionId,
      runId: `run_history_${seq}`,
      type: "message.user",
      payload: {
        role: seq % 2 === 0 ? "assistant" : "user",
        text: `message ${seq}`
      }
    }),
    seq
  };
}

function runEvent(seq: number, type: ReturnType<typeof createEvent>["type"], runId = "run_history") {
  return {
    ...createEvent({
      sessionId: "adlg_history",
      runId,
      type,
      payload: type === "assistant.delta" || type === "assistant.message"
        ? { text: `assistant ${seq}` }
        : type === "message.user"
          ? { text: `user ${seq}` }
          : {}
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

  it("filters events by session id while reading paged chunks", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 3, maxBytesPerChunk: 1024 * 1024 });
    for (let seq = 1; seq <= 6; seq += 1) {
      store.append(event(seq, seq % 2 === 0 ? "adlg_even" : "adlg_odd"));
    }

    const page = store.load({ direction: "backward", sessionId: "adlg_even", limit: 2 });

    expect(page.events.map((item) => item.seq)).toEqual([4, 6]);
    expect(page.page.hasMoreBefore).toBe(true);
    rmSync(stateRoot, { recursive: true, force: true });
  });

  it("expands backward page edges to complete the visible turn", () => {
    const stateRoot = tempStateRoot();
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 3, maxBytesPerChunk: 1024 * 1024 });
    store.append(runEvent(1, "turn.started"));
    store.append(runEvent(2, "message.user"));
    store.append(runEvent(3, "assistant.delta"));
    store.append(runEvent(4, "assistant.delta"));
    store.append(runEvent(5, "assistant.message"));
    store.append(runEvent(6, "turn.completed"));

    const page = store.load({ direction: "backward", limit: 2 });

    expect(page.events.map((item) => item.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(page.page.hasMoreBefore).toBe(false);
    rmSync(stateRoot, { recursive: true, force: true });
  });

  it("migrates legacy single-file transcript into chunked history", () => {
    const stateRoot = tempStateRoot();
    const legacyEvents = [event(1), event(2), event(3)];
    writeFileSync(join(stateRoot, "transcript-events.jsonl"), `${legacyEvents.map((item) => JSON.stringify(item)).join("\n")}\n`);
    const store = new ChunkedTranscriptStore(stateRoot, { maxEventsPerChunk: 2, maxBytesPerChunk: 1024 * 1024 });

    const index = store.initialize();
    const latest = store.load({ direction: "backward", limit: 10 });

    expect(index.latestSeq).toBe(3);
    expect(index.chunks.length).toBeGreaterThan(1);
    expect(latest.events.map((item) => item.seq)).toEqual([1, 2, 3]);
    rmSync(stateRoot, { recursive: true, force: true });
  });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { ReplayBuffer } from "./replay-buffer.js";
import type { BridgeEvent } from "../events/bridge-event.js";

const event = (type: "run_started" | "complete", runId: string): BridgeEvent => ({
  type,
  sessionId: "session-1",
  runId,
  timestamp: "2026-04-30T00:00:00.000Z"
});

test("replays events after a sequence number", () => {
  const buffer = new ReplayBuffer<BridgeEvent>({ maxEvents: 10 });

  const first = buffer.push(event("run_started", "run-1"));
  const second = buffer.push(event("complete", "run-1"));
  const third = buffer.push(event("run_started", "run-2"));

  assert.equal(first.seq, 1);
  assert.equal(second.seq, 2);
  assert.equal(third.seq, 3);
  assert.deepEqual(buffer.after(1).map((entry) => entry.seq), [2, 3]);
});

test("caps stored replay events at the configured maximum", () => {
  const buffer = new ReplayBuffer<BridgeEvent>({ maxEvents: 2 });

  buffer.push(event("run_started", "run-1"));
  buffer.push(event("complete", "run-1"));
  buffer.push(event("run_started", "run-2"));

  assert.deepEqual(buffer.snapshot().map((entry) => entry.seq), [2, 3]);
});

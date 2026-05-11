import { describe, expect, it } from "vitest";
import { buildQueueSnapshot, cancelQueuedRun, type ProcessQueueItem } from "../../src/sessions/process-queue-state";

function item(runId: string, position: number): ProcessQueueItem {
  return {
    runId,
    messageId: `msg_${runId}`,
    textPreview: `message ${runId}`,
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
    if (!result.cancelled) {
      throw new Error("expected queued run to be cancelled");
    }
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

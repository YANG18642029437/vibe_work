import { describe, expect, it } from "vitest"
import {
  initialSessionRuntimeState,
  reduceAgentEvent,
} from "./event-reducer"
import type { AgentEventEnvelope } from "./event-types"

describe("agent event reducer", () => {
  it("keeps the run id on file changes and records the last completed run", () => {
    const changed = reduceAgentEvent(
      initialSessionRuntimeState,
      event({
        seq: 1,
        runId: "run_1",
        type: "file_changed",
        payload: { path: "app/gomoku/src/main.ts", changeType: "updated" },
      }),
    )

    expect(changed.changedFiles[0]).toMatchObject({
      path: "app/gomoku/src/main.ts",
      runId: "run_1",
    })

    const completed = reduceAgentEvent(
      changed,
      event({
        seq: 2,
        runId: "run_1",
        type: "turn.completed",
        payload: { status: "completed" },
      }),
    )

    expect(completed.lastCompletedRunId).toBe("run_1")
  })
})

function event(input: Partial<AgentEventEnvelope> & Pick<AgentEventEnvelope, "seq" | "type">): AgentEventEnvelope {
  return {
    sessionId: "session_1",
    timestamp: "2026-05-19T00:00:00.000Z",
    payload: {},
    ...input,
  }
}

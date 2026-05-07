import { describe, expect, it } from "vitest"
import type { AgentEventEnvelope } from "./event-types"
import { initialSessionRuntimeState, reduceAgentEvent } from "./event-reducer"

describe("reduceAgentEvent", () => {
  it("streams assistant deltas into one assistant message and completes the turn", () => {
    let state = initialSessionRuntimeState

    state = reduceAgentEvent(state, event(1, "connected"))
    state = reduceAgentEvent(state, event(2, "run_started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "user_message", { runId: "run_1", payload: { text: "做一个待办应用" } }))
    state = reduceAgentEvent(state, event(4, "assistant_delta", { runId: "run_1", payload: { text: "好的，" } }))
    state = reduceAgentEvent(state, event(5, "assistant_delta", { runId: "run_1", payload: { text: "我开始处理。" } }))
    state = reduceAgentEvent(state, event(6, "complete", { runId: "run_1" }))

    expect(state.connectionState).toBe("connected")
    expect(state.processState).toBe("idle")
    expect(state.messages).toHaveLength(2)
    expect(state.messages[1]).toMatchObject({
      role: "assistant",
      text: "好的，我开始处理。",
      streaming: false,
    })
  })

  it("closes the runtime after browser takeover", () => {
    const connected = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))
    const state = reduceAgentEvent(connected, event(2, "browser_takeover"))

    expect(state.connectionState).toBe("closed")
    expect(state.processState).toBe("terminated")
    expect(state.composerDisabled).toBe(true)
    expect(state.takeoverMessage).toBe("该项目已在另一个浏览器中打开")
    expect(state.messages.at(-1)).toMatchObject({
      role: "system",
      text: "该项目已在另一个浏览器中打开",
    })
  })
})

function event(
  seq: number,
  type: AgentEventEnvelope["type"],
  options: Partial<AgentEventEnvelope> = {},
): AgentEventEnvelope {
  return {
    seq,
    type,
    sessionId: "session_1",
    timestamp: `2026-05-07T10:00:0${seq}.000Z`,
    payload: {},
    ...options,
  }
}

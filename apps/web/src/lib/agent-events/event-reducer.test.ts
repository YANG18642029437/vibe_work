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

  it("shows a waiting state after run start before assistant output", () => {
    const connected = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))
    const running = reduceAgentEvent(connected, event(2, "run_started", { runId: "run_1" }))

    expect(running.processState).toBe("in_turn")
    expect(running.activeRunId).toBe("run_1")
    expect(running.waitingForAssistant).toBe(true)

    const withDelta = reduceAgentEvent(running, event(3, "assistant_delta", { runId: "run_1", payload: { text: "OK" } }))

    expect(withDelta.waitingForAssistant).toBe(false)
  })

  it("captures reasoning blocks and context usage from runtime events", () => {
    let state = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))

    state = reduceAgentEvent(state, event(2, "run_started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "reasoning", { runId: "run_1", payload: { text: "分析项目结构" } }))
    state = reduceAgentEvent(state, event(4, "status", {
      payload: {
        model: "gpt-5.5",
        availableModels: ["gpt-5.5", "gpt-5.4"],
        context: {
          usedTokens: 1200,
          totalTokens: 8000,
          remainingTokens: 6800,
          remainingPercent: 85,
          source: "provider",
        },
      },
    }))

    expect(state.reasoningBlocks).toEqual([
      {
        id: "reasoning-run_1",
        runId: "run_1",
        text: "分析项目结构",
        streaming: true,
      },
    ])
    expect(state.model).toBe("gpt-5.5")
    expect(state.availableModels).toEqual(["gpt-5.5", "gpt-5.4"])
    expect(state.contextUsage).toMatchObject({
      usedTokens: 1200,
      totalTokens: 8000,
      remainingPercent: 85,
      source: "provider",
    })

    state = reduceAgentEvent(state, event(5, "complete", { runId: "run_1" }))

    expect(state.reasoningBlocks[0]?.streaming).toBe(false)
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

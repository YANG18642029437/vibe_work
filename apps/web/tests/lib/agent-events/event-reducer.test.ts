import { describe, expect, it } from "vitest"
import type { AgentEventEnvelope } from "@/lib/agent-events/event-types"
import { initialSessionRuntimeState, reduceAgentEvent } from "@/lib/agent-events/event-reducer"

describe("reduceAgentEvent", () => {
  it("streams assistant deltas into one assistant message and completes the turn", () => {
    let state = initialSessionRuntimeState

    state = reduceAgentEvent(state, event(1, "connected"))
    state = reduceAgentEvent(state, event(2, "turn.started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "message.user", { runId: "run_1", payload: { text: "做一个待办应用" } }))
    state = reduceAgentEvent(state, event(4, "assistant.delta", { runId: "run_1", payload: { text: "好的，" } }))
    state = reduceAgentEvent(state, event(5, "assistant.delta", { runId: "run_1", payload: { text: "我开始处理。" } }))
    state = reduceAgentEvent(state, event(6, "turn.completed", { runId: "run_1" }))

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
    const state = reduceAgentEvent(connected, event(2, "browser.takeover"))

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
    const running = reduceAgentEvent(connected, event(2, "turn.started", { runId: "run_1" }))

    expect(running.processState).toBe("running")
    expect(running.activeRunId).toBe("run_1")
    expect(running.waitingForAssistant).toBe(true)

    const withDelta = reduceAgentEvent(running, event(3, "assistant.delta", { runId: "run_1", payload: { text: "OK" } }))

    expect(withDelta.waitingForAssistant).toBe(false)
  })

  it("captures reasoning blocks and context usage from runtime events", () => {
    let state = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))

    state = reduceAgentEvent(state, event(2, "turn.started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "reasoning.delta", { runId: "run_1", payload: { text: "分析项目结构" } }))
    state = reduceAgentEvent(state, event(4, "status", {
      payload: {
        model: "gpt-5.5",
        availableModels: ["gpt-5.5", "gpt-5.4"],
        context: {
          usedTokens: 1200,
          totalTokens: 8000,
          remainingTokens: 6800,
          usedPercent: 15,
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
      usedPercent: 15,
      remainingPercent: 85,
      source: "provider",
    })

    state = reduceAgentEvent(state, event(5, "turn.completed", { runId: "run_1" }))

    expect(state.reasoningBlocks[0]?.streaming).toBe(false)
  })

  it("updates process state from status event", () => {
    let state = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))
    state = reduceAgentEvent(state, event(2, "status", { payload: { processState: "interrupting" } }))
    expect(state.processState).toBe("interrupting")

    state = reduceAgentEvent(state, event(3, "status", { payload: { processState: "idle" } }))
    expect(state.processState).toBe("idle")
    expect(state.waitingForAssistant).toBe(false)
  })

  it("merges queue_changed payload into runtime queue state", () => {
    const state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "queue_changed", {
        payload: {
          processState: "running",
          activeRunId: "run_a",
          queuedCount: 1,
          queuedRunIds: ["run_b"],
          updatedAt: "2026-05-11T12:01:00.000Z",
        },
      }),
    )

    expect(state.processState).toBe("running")
    expect(state.queue).toEqual({
      processState: "running",
      activeRunId: "run_a",
      queuedCount: 1,
      queuedRunIds: ["run_b"],
      updatedAt: "2026-05-11T12:01:00.000Z",
    })
  })

  it("restores model and permission mode from connected snapshot", () => {
    const state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "connected", {
        payload: {
          snapshot: {
            processState: "idle",
            defaults: {
              model: "gpt-5.5",
              permissionMode: "plan",
            },
          },
        },
      }),
    )

    expect(state.model).toBe("gpt-5.5")
    expect(state.permissionMode).toBe("plan")
    expect(state.processState).toBe("idle")
  })

  it("restores structured model options from connected snapshot", () => {
    const state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "connected", {
        payload: {
          snapshot: {
            processState: "idle",
            defaults: {
              model: "glm-5.1",
              permissionMode: "acceptEdits",
            },
            availableModels: ["glm-5.1", "kimi-k2.6"],
            availableModelOptions: [
              { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
              { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
            ],
          },
        },
      }),
    )

    expect(state.model).toBe("glm-5.1")
    expect(state.availableModels).toEqual(["glm-5.1", "kimi-k2.6"])
    expect(state.availableModelOptions).toEqual([
      { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
      { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
    ])
  })

  it("updates structured model options from status events", () => {
    const state = reduceAgentEvent(
      {
        ...initialSessionRuntimeState,
        model: "glm-5.1",
        availableModels: ["glm-5.1"],
        availableModelOptions: [{ id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" }],
      },
      event(2, "status", {
        payload: {
          model: "kimi-k2.6",
          availableModels: ["glm-5.1", "kimi-k2.6"],
          availableModelOptions: [
            { id: "glm-5.1", label: "GLM 5.1", provider: "codex", runnerMode: "codex_app_server" },
            { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
          ],
        },
      }),
    )

    expect(state.model).toBe("kimi-k2.6")
    expect(state.availableModelOptions.map((model) => model.label)).toEqual(["GLM 5.1", "Kimi K2.6"])
  })

  it("applies mode-change only when modeVersion moves forward", () => {
    let state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "connected", {
        payload: {
          snapshot: {
            processState: "idle",
            defaults: {
              model: "gpt-5.5",
              permissionMode: "acceptEdits",
            },
            modeVersion: 2,
          },
        },
      }),
    )

    state = reduceAgentEvent(
      state,
      event(2, "mode-change", {
        payload: {
          permissionMode: "plan",
          modeVersion: 3,
          processState: "running",
        },
      }),
    )

    expect(state.permissionMode).toBe("plan")
    expect(state.processState).toBe("running")

    state = reduceAgentEvent(
      state,
      event(3, "mode-change", {
        payload: {
          permissionMode: "default",
          modeVersion: 2,
          processState: "idle",
        },
      }),
    )

    expect(state.permissionMode).toBe("plan")
    expect(state.processState).toBe("running")
  })

  it("switches back to connected when reconnecting state receives live events", () => {
    const reconnectingState = {
      ...initialSessionRuntimeState,
      connectionState: "reconnecting" as const,
      errorMessage: "SSE 连接中断，正在等待浏览器自动重连",
    }

    const state = reduceAgentEvent(reconnectingState, event(1, "heartbeat"))

    expect(state.connectionState).toBe("connected")
    expect(state.errorMessage).toBeUndefined()
  })

  it("builds render items for thinking, tool call, and tool result", () => {
    let state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "connected", {
        payload: {
          snapshot: {
            processState: "idle",
            defaults: {
              model: "gpt-5.5",
              permissionMode: "acceptEdits",
            },
          },
        },
      }),
    )

    state = reduceAgentEvent(state, event(2, "turn.started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "reasoning.delta", { runId: "run_1", payload: { text: "分析中" } }))
    state = reduceAgentEvent(
      state,
      event(4, "tool.started", {
        runId: "run_1",
        payload: { toolCallId: "tool_1", name: "exec_command", input: { cmd: "ls" } },
      }),
    )
    state = reduceAgentEvent(
      state,
      event(5, "tool.output", {
        runId: "run_1",
        payload: { toolCallId: "tool_1", name: "exec_command", output: "README.md" },
      }),
    )

    const thinking = state.renderItems.find((item) => item.type === "thinking")
    expect(thinking).toMatchObject({ type: "thinking", text: "分析中" })

    const toolCallIndex = state.renderItems.findIndex((item) => item.type === "tool_call" && item.toolCallId === "tool_1")
    const toolResultIndex = state.renderItems.findIndex(
      (item) => item.type === "tool_result" && item.toolCallId === "tool_1",
    )
    expect(toolCallIndex).toBeGreaterThanOrEqual(0)
    expect(toolResultIndex).toBeGreaterThan(toolCallIndex)
  })

  it("keeps tool blocks in chronological order between assistant text chunks", () => {
    let state = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))
    state = reduceAgentEvent(state, event(2, "turn.started", { runId: "run_1" }))
    state = reduceAgentEvent(state, event(3, "assistant.delta", { runId: "run_1", payload: { text: "先看下资料。" } }))
    state = reduceAgentEvent(
      state,
      event(4, "tool.started", {
        runId: "run_1",
        payload: { toolCallId: "tool_ws_1", name: "WebSearch", input: { query: "rust beginner" } },
      }),
    )
    state = reduceAgentEvent(
      state,
      event(5, "tool.output", {
        runId: "run_1",
        payload: { toolCallId: "tool_ws_1", name: "WebSearch", output: "found links" },
      }),
    )
    state = reduceAgentEvent(state, event(6, "assistant.delta", { runId: "run_1", payload: { text: "给你结论。" } }))

    const firstAssistantIndex = state.renderItems.findIndex(
      (item) => item.type === "text" && item.role === "assistant" && item.text.includes("先看下资料。"),
    )
    const toolCallIndex = state.renderItems.findIndex((item) => item.type === "tool_call" && item.toolCallId === "tool_ws_1")
    const toolResultIndex = state.renderItems.findIndex(
      (item) => item.type === "tool_result" && item.toolCallId === "tool_ws_1",
    )
    const secondAssistantIndex = state.renderItems.findIndex(
      (item) => item.type === "text" && item.role === "assistant" && item.text.includes("给你结论。"),
    )

    expect(firstAssistantIndex).toBeGreaterThanOrEqual(0)
    expect(toolCallIndex).toBeGreaterThan(firstAssistantIndex)
    expect(toolResultIndex).toBeGreaterThan(toolCallIndex)
    expect(secondAssistantIndex).toBeGreaterThan(toolResultIndex)
  })

  it("upserts repeated tool.started events for the same tool call", () => {
    let state = reduceAgentEvent(initialSessionRuntimeState, event(1, "connected"))

    state = reduceAgentEvent(
      state,
      event(2, "tool.started", {
        runId: "run_1",
        payload: { toolCallId: "tool_same_1", name: "Bash" },
      }),
    )
    state = reduceAgentEvent(
      state,
      event(3, "tool.started", {
        runId: "run_1",
        payload: {
          toolCallId: "tool_same_1",
          name: "Read",
          input: { filePath: "README.md" },
        },
      }),
    )

    expect(state.tools).toHaveLength(1)
    expect(state.tools[0]).toMatchObject({
      id: "tool_same_1",
      name: "Read",
      status: "running",
    })

    const toolCalls = state.renderItems.filter(
      (item) => item.type === "tool_call" && item.toolCallId === "tool_same_1",
    )
    expect(toolCalls).toHaveLength(1)
    expect(toolCalls[0]).toMatchObject({
      type: "tool_call",
      name: "Read",
      input: { filePath: "README.md" },
    })
  })

  it("stores unknown event payloads as unknown render items for fallback rendering", () => {
    const state = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "vendor.custom.event" as AgentEventEnvelope["type"], {
        payload: {
          foo: "bar",
        },
      }),
    )

    expect(state.renderItems).toHaveLength(1)
    expect(state.renderItems[0]).toMatchObject({
      type: "unknown",
      eventType: "vendor.custom.event",
      rawPayload: {
        foo: "bar",
      },
    })
  })

  it("merges enhanced file_changed payloads and keeps latest state per path", () => {
    const first = reduceAgentEvent(
      initialSessionRuntimeState,
      event(1, "file_changed", {
        timestamp: "2026-05-11T12:00:00.000Z",
        payload: {
          path: "src/App.tsx",
          changeType: "created",
          source: "observer",
          modifiedAt: "2026-05-11T12:00:00.000Z",
        },
      }),
    )
    const second = reduceAgentEvent(
      first,
      event(2, "file_changed", {
        timestamp: "2026-05-11T12:00:01.000Z",
        payload: {
          path: "src/App.tsx",
          changeType: "updated",
          source: "git_status",
          gitStatus: "modified",
        },
      }),
    )

    expect(second.changedFiles).toEqual([
      {
        path: "src/App.tsx",
        changeType: "updated",
        source: "git_status",
        gitStatus: "modified",
        lastSeenAt: "2026-05-11T12:00:01.000Z",
      },
    ])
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

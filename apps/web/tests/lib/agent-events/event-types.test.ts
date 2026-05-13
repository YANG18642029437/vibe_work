import { describe, expect, it } from "vitest"
import { AGENT_EVENT_TYPES } from "@/lib/agent-events/event-types"

describe("AGENT_EVENT_TYPES", () => {
  it("includes named SSE events emitted by agent-dialog", () => {
    expect(AGENT_EVENT_TYPES).toContain("connected")
    expect(AGENT_EVENT_TYPES).toContain("assistant.delta")
    expect(AGENT_EVENT_TYPES).toContain("reasoning.delta")
    expect(AGENT_EVENT_TYPES).toContain("browser.takeover")
  })
})

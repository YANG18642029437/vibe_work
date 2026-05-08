import { useEffect, useReducer } from "react"
import { createAgentEventSource, parseAgentEvent } from "@/lib/api/agent-dialog-client"
import {
  initialSessionRuntimeState,
  reduceAgentEvent,
  type SessionRuntimeState,
} from "@/lib/agent-events/event-reducer"
import { AGENT_EVENT_TYPES } from "@/lib/agent-events/event-types"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"

type Action =
  | { type: "reset" }
  | { type: "event"; event: Parameters<typeof reduceAgentEvent>[1] }
  | { type: "stream_error"; message: string }

function reducer(state: SessionRuntimeState, action: Action): SessionRuntimeState {
  switch (action.type) {
    case "reset":
      return initialSessionRuntimeState
    case "event":
      return reduceAgentEvent(state, action.event)
    case "stream_error":
      if (state.connectionState === "closed") {
        return state
      }
      return {
        ...state,
        connectionState: "reconnecting",
        errorMessage: action.message,
      }
  }
}

export function useAgentSessionStream(sessionView?: ProjectSessionView) {
  const [state, dispatch] = useReducer(reducer, initialSessionRuntimeState)

  useEffect(() => {
    if (!sessionView?.session.agentDialogSessionId || !sessionView.browserLease.browserClientId) {
      return
    }

    dispatch({ type: "reset" })
    const source = createAgentEventSource({
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      browserClientId: sessionView.browserLease.browserClientId,
    })

    const handleEvent = (message: MessageEvent<string> | Event) => {
      if (!("data" in message) || typeof message.data !== "string") {
        return
      }
      const event = parseAgentEvent(message)
      dispatch({ type: "event", event })
      if (event.type === "browser.takeover") {
        source.close()
      }
    }

    source.onmessage = handleEvent
    for (const eventType of AGENT_EVENT_TYPES) {
      source.addEventListener(eventType, handleEvent)
    }

    source.onerror = () => {
      dispatch({ type: "stream_error", message: "SSE 连接中断，正在等待浏览器自动重连" })
    }

    return () => {
      for (const eventType of AGENT_EVENT_TYPES) {
        source.removeEventListener(eventType, handleEvent)
      }
      source.close()
    }
  }, [sessionView])

  return state
}

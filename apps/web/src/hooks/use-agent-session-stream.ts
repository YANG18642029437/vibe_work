import { useEffect, useReducer } from "react"
import { createAgentEventSource, loadAgentTranscript, parseAgentEvent } from "@/lib/api/agent-dialog-client"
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
    const expectedSessionId = sessionView.session.agentDialogSessionId

    dispatch({ type: "reset" })
    let disposed = false
    let source: EventSource | undefined
    let latestSeq = 0

    const handleEvent = (message: MessageEvent<string> | Event) => {
      if (!("data" in message) || typeof message.data !== "string") {
        return
      }
      const event = parseAgentEvent(message)
      if (event.sessionId && event.sessionId !== expectedSessionId) {
        return
      }
      latestSeq = Math.max(latestSeq, event.seq ?? 0)
      dispatch({ type: "event", event })
      if (event.type === "browser.takeover") {
        source?.close()
      }
      if (event.type === "replay_gap") {
        void syncTranscript(latestSeq)
      }
    }

    const syncTranscript = async (afterSeq?: number) => {
      let cursor = afterSeq
      while (!disposed) {
        const chunk = await loadAgentTranscript({
          agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
          agentDialogSessionId: sessionView.session.agentDialogSessionId,
          accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
          afterSeq: cursor,
        })
        for (const event of chunk.events) {
          if (event.sessionId && event.sessionId !== expectedSessionId) {
            continue
          }
          latestSeq = Math.max(latestSeq, event.seq ?? 0)
          dispatch({ type: "event", event })
        }
        if (!chunk.hasMore || chunk.events.length === 0) {
          break
        }
        cursor = chunk.events[chunk.events.length - 1]?.seq
      }
    }

    const start = async () => {
      try {
        await syncTranscript()
      } catch {
        // transcript preload failure should not block realtime SSE
      }
      if (disposed) {
        return
      }
      source = createAgentEventSource({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        browserClientId: sessionView.browserLease.browserClientId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      source.onmessage = handleEvent
      for (const eventType of AGENT_EVENT_TYPES) {
        source.addEventListener(eventType, handleEvent)
      }

      source.onerror = (event) => {
        // SSE payload event name can also be "error" and may trigger this callback in some runtimes.
        // For payload events, keep reducer handling and do not treat them as transport disconnect.
        if ("data" in event && typeof event.data === "string" && event.data.length > 0) {
          return
        }
        if (disposed || !source) {
          return
        }
        // Only mark reconnecting when transport is actually reconnecting.
        // `readyState === OPEN` can happen when payload event name is "error".
        if (source.readyState !== EventSource.CONNECTING) {
          return
        }
        dispatch({ type: "stream_error", message: "SSE 连接中断，正在等待浏览器自动重连" })
      }
    }

    void start()

    return () => {
      disposed = true
      if (!source) {
        return
      }
      for (const eventType of AGENT_EVENT_TYPES) {
        source.removeEventListener(eventType, handleEvent)
      }
      source.close()
    }
  }, [sessionView])

  return state
}

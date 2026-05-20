import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import { createAgentEventSource, loadAgentTranscript, parseAgentEvent } from "@/lib/api/agent-dialog-client"
import {
  initialSessionRuntimeState,
  reduceAgentEvent,
  reduceAgentEvents,
  type SessionRuntimeState,
} from "@/lib/agent-events/event-reducer"
import { AGENT_EVENT_TYPES } from "@/lib/agent-events/event-types"
import type { AgentEventEnvelope } from "@/lib/agent-events/event-types"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"

type Action =
  | { type: "reset" }
  | { type: "event"; event: Parameters<typeof reduceAgentEvent>[1] }
  | { type: "replace_events"; events: AgentEventEnvelope[] }
  | { type: "stream_error"; message: string }

interface TranscriptHistoryState {
  loadingInitial: boolean
  loadingOlder: boolean
  hasMoreBefore: boolean
  errorMessage?: string
}

function reducer(state: SessionRuntimeState, action: Action): SessionRuntimeState {
  switch (action.type) {
    case "reset":
      return initialSessionRuntimeState
    case "event":
      return reduceAgentEvent(state, action.event)
    case "replace_events":
      return reduceAgentEvents(action.events)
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
  const eventsBySeqRef = useRef<Map<number, AgentEventEnvelope>>(new Map())
  const latestSeqRef = useRef(0)
  const beforeSeqRef = useRef<number | undefined>(undefined)
  const hasMoreBeforeRef = useRef(false)
  const loadingOlderRef = useRef(false)
  const [history, setHistory] = useState<TranscriptHistoryState>({
    loadingInitial: false,
    loadingOlder: false,
    hasMoreBefore: false,
  })

  const mergeEvents = useCallback((events: AgentEventEnvelope[], expectedSessionId: string) => {
    for (const event of events) {
      if (event.sessionId && event.sessionId !== expectedSessionId) {
        continue
      }
      eventsBySeqRef.current.set(event.seq, event)
      latestSeqRef.current = Math.max(latestSeqRef.current, event.seq ?? 0)
    }
    dispatch({ type: "replace_events", events: Array.from(eventsBySeqRef.current.values()) })
  }, [])

  const loadOlderTranscript = useCallback(async () => {
    if (!sessionView?.session.agentDialogSessionId || loadingOlderRef.current || !hasMoreBeforeRef.current) {
      return
    }
    const beforeSeq = beforeSeqRef.current
    if (beforeSeq === undefined) {
      return
    }
    const expectedSessionId = sessionView.session.agentDialogSessionId
    loadingOlderRef.current = true
    setHistory((current) => ({ ...current, loadingOlder: true, errorMessage: undefined }))
    try {
      const chunk = await loadAgentTranscript({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: expectedSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        direction: "backward",
        beforeSeq,
        limit: 80,
      })
      mergeEvents(chunk.events, expectedSessionId)
      beforeSeqRef.current = chunk.page?.fromSeq ?? beforeSeqRef.current
      hasMoreBeforeRef.current = chunk.page?.hasMoreBefore ?? false
      setHistory((current) => ({
        ...current,
        hasMoreBefore: hasMoreBeforeRef.current,
      }))
    } catch (error) {
      setHistory((current) => ({
        ...current,
        errorMessage: error instanceof Error ? error.message : "历史记录加载失败",
      }))
    } finally {
      loadingOlderRef.current = false
      setHistory((current) => ({ ...current, loadingOlder: false }))
    }
  }, [mergeEvents, sessionView])

  useEffect(() => {
    if (!sessionView?.session.agentDialogSessionId || !sessionView.browserLease.browserClientId) {
      return
    }
    const expectedSessionId = sessionView.session.agentDialogSessionId

    dispatch({ type: "reset" })
    eventsBySeqRef.current = new Map()
    latestSeqRef.current = 0
    beforeSeqRef.current = undefined
    hasMoreBeforeRef.current = false
    loadingOlderRef.current = false
    setHistory({
      loadingInitial: true,
      loadingOlder: false,
      hasMoreBefore: false,
    })
    let disposed = false
    let source: EventSource | undefined

    const handleEvent = (message: MessageEvent<string> | Event) => {
      if (!("data" in message) || typeof message.data !== "string") {
        return
      }
      const event = parseAgentEvent(message)
      if (event.sessionId && event.sessionId !== expectedSessionId) {
        return
      }
      mergeEvents([event], expectedSessionId)
      if (event.type === "browser.takeover") {
        source?.close()
      }
      if (event.type === "replay_gap") {
        void syncForwardTranscript()
      }
    }

    const loadInitialTranscript = async () => {
      const chunk = await loadAgentTranscript({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        direction: "backward",
        limit: 80,
      })
      if (disposed) {
        return
      }
      mergeEvents(chunk.events, expectedSessionId)
      beforeSeqRef.current = chunk.page?.fromSeq ?? undefined
      hasMoreBeforeRef.current = chunk.page?.hasMoreBefore ?? false
      setHistory((current) => ({
        ...current,
        loadingInitial: false,
        hasMoreBefore: hasMoreBeforeRef.current,
      }))
    }

    const syncForwardTranscript = async () => {
      const chunk = await loadAgentTranscript({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        direction: "forward",
        afterSeq: latestSeqRef.current,
        limit: 200,
      })
      if (!disposed) {
        mergeEvents(chunk.events, expectedSessionId)
      }
    }

    const start = async () => {
      try {
        await loadInitialTranscript()
      } catch (error) {
        setHistory((current) => ({
          ...current,
          loadingInitial: false,
          errorMessage: error instanceof Error ? error.message : "历史记录加载失败",
        }))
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
  }, [mergeEvents, sessionView])

  return {
    state,
    history,
    loadOlderTranscript,
  }
}

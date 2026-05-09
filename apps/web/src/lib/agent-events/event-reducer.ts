import type {
  AgentEventEnvelope,
  ApprovalPayload,
  ContextUsagePayload,
  DeferredQueuePayload,
  ErrorPayload,
  FileChangedPayload,
  MessagePayload,
  ReasoningPayload,
  StatusPayload,
  ToolPayload,
} from "./event-types"

export type ConnectionState = "connecting" | "connected" | "reconnecting" | "closed"
export type ProcessState = "idle" | "running" | "waiting_approval" | "interrupting" | "failed" | "terminated"

export interface ConversationMessage {
  id: string
  role: "user" | "assistant" | "system"
  text: string
  runId?: string
  streaming?: boolean
}

export interface ToolActivity {
  id: string
  runId?: string
  name: string
  status: "running" | "completed"
  output?: string
}

export interface ApprovalRequest {
  id: string
  title: string
  body?: string
}

export interface DeferredMessage {
  id: string
  text: string
}

export interface ReasoningBlock {
  id: string
  runId?: string
  text: string
  streaming: boolean
}

export interface ChangedFile {
  path: string
  changeType: "created" | "updated" | "deleted"
}

export interface SessionRuntimeState {
  connectionState: ConnectionState
  processState: ProcessState
  messages: ConversationMessage[]
  reasoningBlocks: ReasoningBlock[]
  tools: ToolActivity[]
  pendingApprovals: ApprovalRequest[]
  deferredMessages: DeferredMessage[]
  changedFiles: ChangedFile[]
  contextUsage?: ContextUsagePayload
  model?: string
  availableModels: string[]
  permissionMode?: string
  activeRunId?: string
  lastSeq?: number
  lastSeenAt?: string
  replayGap: boolean
  composerDisabled: boolean
  waitingForAssistant: boolean
  takeoverMessage?: string
  errorMessage?: string
  recentEventKeys: string[]
}

export const initialSessionRuntimeState: SessionRuntimeState = {
  connectionState: "connecting",
  processState: "idle",
  messages: [],
  reasoningBlocks: [],
  tools: [],
  pendingApprovals: [],
  deferredMessages: [],
  changedFiles: [],
  availableModels: [],
  replayGap: false,
  composerDisabled: false,
  waitingForAssistant: false,
  recentEventKeys: [],
}

export function reduceAgentEvent(
  state: SessionRuntimeState,
  event: AgentEventEnvelope,
): SessionRuntimeState {
  const hasSeq = Number.isFinite(event.seq)
  if (hasSeq && state.lastSeq !== undefined && event.seq <= state.lastSeq) {
    return state
  }
  const fallbackKey = hasSeq ? undefined : buildFallbackEventKey(event)
  if (fallbackKey && state.recentEventKeys.includes(fallbackKey)) {
    return state
  }

  const shouldMarkConnected =
    state.connectionState !== "closed" && event.type !== "replay_gap" && event.type !== "browser.takeover"

  const next = {
    ...state,
    lastSeq: event.seq,
    lastSeenAt: event.timestamp,
    connectionState: shouldMarkConnected ? "connected" : state.connectionState,
    replayGap: event.type === "replay_gap" ? true : false,
    errorMessage: shouldMarkConnected ? undefined : state.errorMessage,
    recentEventKeys: rememberEventKey(state.recentEventKeys, fallbackKey),
  }

  switch (event.type) {
    case "connected":
    case "session.state": {
      const connectedPayload = toRecord(event.payload)
      const snapshot = toRecord(connectedPayload?.snapshot)
      const defaults = toRecord(snapshot?.defaults)
      const processStateFromSnapshot = toProcessState(snapshot?.processState)
      return {
        ...next,
        connectionState: "connected",
        processState: processStateFromSnapshot ?? "idle",
        model: stringOrUndefined(defaults?.model) ?? next.model,
        permissionMode: stringOrUndefined(defaults?.permissionMode) ?? next.permissionMode,
        composerDisabled: false,
        takeoverMessage: undefined,
        errorMessage: undefined,
      }
    }
    case "turn.started":
      return {
        ...next,
        activeRunId: event.runId,
        processState: "running",
        waitingForAssistant: true,
      }
    case "reasoning.delta":
      return {
        ...next,
        reasoningBlocks: appendReasoningBlock(next.reasoningBlocks, event),
        processState: "running",
      }
    case "message.user":
      return {
        ...next,
        messages: appendMessage(next.messages, event, "user"),
      }
    case "assistant.delta":
      return {
        ...next,
        messages: appendAssistantDelta(next.messages, event),
        processState: "running",
        waitingForAssistant: false,
      }
    case "assistant.message":
      return {
        ...next,
        messages: finalizeAssistantMessage(next.messages, event),
        waitingForAssistant: false,
      }
    case "tool.started":
      return {
        ...next,
        tools: appendToolStarted(next.tools, event),
      }
    case "tool.output":
      return {
        ...next,
        tools: appendToolOutput(next.tools, event),
      }
    case "file_changed":
      return {
        ...next,
        changedFiles: appendChangedFile(next.changedFiles, event),
      }
    case "approval.requested":
      return {
        ...next,
        processState: "waiting_approval",
        pendingApprovals: appendApproval(next.pendingApprovals, event),
      }
    case "approval.resolved":
      return {
        ...next,
        pendingApprovals: removeApproval(next.pendingApprovals, event),
        processState: "running",
      }
    case "deferred_queue_changed":
      return {
        ...next,
        deferredMessages: normalizeDeferredMessages(event.payload as DeferredQueuePayload),
      }
    case "status":
      return mergeStatus(next, event)
    case "error":
      return {
        ...next,
        processState: "failed",
        errorMessage: errorMessage(event),
        waitingForAssistant: false,
      }
    case "turn.completed": {
      const completed = mergeStatus(next, event)
      return {
        ...completed,
        activeRunId: undefined,
        processState: "idle",
        messages: completed.messages.map((message) => ({ ...message, streaming: false })),
        reasoningBlocks: completed.reasoningBlocks.map((block) => ({ ...block, streaming: false })),
        waitingForAssistant: false,
      }
    }
    case "heartbeat":
      return next
    case "replay_gap":
      return {
        ...next,
        replayGap: true,
        connectionState: "reconnecting",
      }
    case "browser.takeover":
      {
        const takeoverMessage = "该项目已在另一个浏览器中打开"
        return {
          ...next,
          connectionState: "closed",
          processState: "terminated",
          composerDisabled: true,
          waitingForAssistant: false,
          takeoverMessage,
          messages: appendSystemMessage(next.messages, event, takeoverMessage),
        }
      }
    default:
      return next
  }
}

function appendSystemMessage(messages: ConversationMessage[], event: AgentEventEnvelope, text: string) {
  const id = `${event.type}-${event.seq}`
  if (messages.some((message) => message.id === id)) {
    return messages
  }
  return [
    ...messages,
    {
      id,
      role: "system" as const,
      text,
      streaming: false,
    },
  ]
}

function appendMessage(
  messages: ConversationMessage[],
  event: AgentEventEnvelope,
  fallbackRole: "user" | "assistant",
) {
  const payload = event.payload as MessagePayload
  const role = payload.role ?? fallbackRole
  const text = payload.text ?? payload.content ?? ""
  return [
    ...messages,
    {
      id: payload.messageId ?? `${event.type}-${event.seq}`,
      role,
      text,
      runId: event.runId,
      streaming: false,
    },
  ]
}

function appendAssistantDelta(messages: ConversationMessage[], event: AgentEventEnvelope) {
  const payload = event.payload as MessagePayload
  const text = payload.text ?? payload.content ?? ""
  const existingIndex = messages.findIndex(
    (message) => message.role === "assistant" && message.runId === event.runId && message.streaming,
  )

  if (existingIndex < 0) {
    return [
      ...messages,
      {
        id: payload.messageId ?? `assistant-${event.runId ?? event.seq}`,
        role: "assistant" as const,
        text,
        runId: event.runId,
        streaming: true,
      },
    ]
  }

  return messages.map((message, index) =>
    index === existingIndex ? { ...message, text: message.text + text } : message,
  )
}

function appendReasoningBlock(blocks: ReasoningBlock[], event: AgentEventEnvelope) {
  const payload = event.payload as ReasoningPayload
  const text = payload.text ?? payload.content ?? ""
  const id = payload.blockId ?? `reasoning-${event.runId ?? event.seq}`
  const existing = blocks.some((block) => block.id === id)

  if (!existing) {
    return [
      ...blocks,
      {
        id,
        runId: event.runId,
        text,
        streaming: true,
      },
    ]
  }

  return blocks.map((block) => (block.id === id ? { ...block, text: block.text + text, streaming: true } : block))
}

function finalizeAssistantMessage(messages: ConversationMessage[], event: AgentEventEnvelope) {
  const payload = event.payload as MessagePayload
  const text = payload.text ?? payload.content ?? ""
  const existingIndex = messages.findIndex(
    (message) => message.role === "assistant" && message.runId === event.runId && message.streaming,
  )

  if (existingIndex < 0) {
    return appendMessage(messages, event, "assistant")
  }

  return messages.map((message, index) =>
    index === existingIndex
      ? {
          ...message,
          id: payload.messageId ?? message.id,
          text: text || message.text,
          streaming: false,
        }
      : message,
  )
}

function appendToolStarted(tools: ToolActivity[], event: AgentEventEnvelope) {
  const payload = event.payload as ToolPayload
  return [
    ...tools,
    {
      id: payload.toolCallId ?? `tool-${event.seq}`,
      runId: event.runId,
      name: payload.name ?? "tool",
      status: "running" as const,
    },
  ]
}

function appendToolOutput(tools: ToolActivity[], event: AgentEventEnvelope) {
  const payload = event.payload as ToolPayload
  const id = payload.toolCallId ?? `tool-${event.seq}`
  const existing = tools.some((tool) => tool.id === id)
  if (!existing) {
    return [
      ...tools,
      {
        id,
        runId: event.runId,
        name: payload.name ?? "tool",
        status: "completed" as const,
        output: payload.output,
      },
    ]
  }

  return tools.map((tool) =>
    tool.id === id
      ? {
          ...tool,
          status: "completed" as const,
          output: payload.output ?? tool.output,
        }
      : tool,
  )
}

function appendChangedFile(changedFiles: ChangedFile[], event: AgentEventEnvelope) {
  const payload = event.payload as FileChangedPayload
  if (!payload.path) {
    return changedFiles
  }
  return [
    {
      path: payload.path,
      changeType: payload.changeType ?? "updated",
    },
    ...changedFiles.filter((file) => file.path !== payload.path),
  ].slice(0, 20)
}

function appendApproval(approvals: ApprovalRequest[], event: AgentEventEnvelope) {
  const payload = event.payload as ApprovalPayload
  const id = payload.approvalId ?? `approval-${event.seq}`
  return [
    ...approvals.filter((approval) => approval.id !== id),
    {
      id,
      title: payload.title ?? "需要确认",
      body: payload.body,
    },
  ]
}

function removeApproval(approvals: ApprovalRequest[], event: AgentEventEnvelope) {
  const payload = event.payload as ApprovalPayload
  if (!payload.approvalId) {
    return approvals
  }
  return approvals.filter((approval) => approval.id !== payload.approvalId)
}

function normalizeDeferredMessages(payload: DeferredQueuePayload) {
  return payload.messages ?? []
}

function mergeStatus(state: SessionRuntimeState, event: AgentEventEnvelope): SessionRuntimeState {
  const payload = event.payload as StatusPayload
  const nextProcessState = payload.processState ?? state.processState
  return {
    ...state,
    model: payload.model ?? state.model,
    availableModels: payload.availableModels ?? state.availableModels,
    contextUsage: payload.context ?? state.contextUsage,
    permissionMode: payload.permissionMode ?? state.permissionMode,
    processState: nextProcessState,
    waitingForAssistant:
      nextProcessState === "idle" || nextProcessState === "failed" || nextProcessState === "terminated"
        ? false
        : state.waitingForAssistant,
  }
}

function errorMessage(event: AgentEventEnvelope) {
  const payload = event.payload as ErrorPayload
  return payload.message ?? payload.code ?? "运行事件处理失败"
}

function toRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined
  }
  return value as Record<string, unknown>
}

function stringOrUndefined(value: unknown) {
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function toProcessState(value: unknown): ProcessState | undefined {
  if (
    value === "idle" ||
    value === "running" ||
    value === "waiting_approval" ||
    value === "interrupting" ||
    value === "failed" ||
    value === "terminated"
  ) {
    return value
  }
  return undefined
}

function buildFallbackEventKey(event: AgentEventEnvelope): string | undefined {
  const payload = toRecord(event.payload)
  const messageId = payload?.messageId
  if (typeof messageId === "string" && messageId.length > 0) {
    return `${event.type}:${event.runId ?? ""}:${messageId}`
  }
  return `${event.type}:${event.runId ?? ""}:${event.timestamp}`
}

function rememberEventKey(existing: string[], key?: string): string[] {
  if (!key) {
    return existing
  }
  const deduped = [...existing.filter((item) => item !== key), key]
  return deduped.length > 200 ? deduped.slice(deduped.length - 200) : deduped
}

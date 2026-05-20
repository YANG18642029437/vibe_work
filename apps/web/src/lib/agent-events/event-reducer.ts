import type {
  AgentEventType,
  AgentEventEnvelope,
  ApprovalPayload,
  ContextUsagePayload,
  DeferredQueuePayload,
  ErrorPayload,
  FileChangedPayload,
  MessagePayload,
  QueueChangedPayload,
  ReasoningPayload,
  RenderItem,
  RuntimeModelOption,
  StatusPayload,
  ToolPayload,
} from "./event-types"

export type ConnectionState = "connecting" | "connected" | "reconnecting" | "closed"
export type ProcessState =
  | "idle"
  | "queued"
  | "running"
  | "waiting_approval"
  | "interrupting"
  | "cancelling"
  | "failed"
  | "terminated"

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

export interface ProcessQueueSummary {
  processState: ProcessState
  activeRunId: string | null
  queuedCount: number
  queuedRunIds: string[]
  updatedAt: string | null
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
  runId?: string
  source?: "provider" | "observer" | "git_status"
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown"
  sizeBytes?: number
  modifiedAt?: string
  lastSeenAt?: string
}

export interface SessionRuntimeState {
  connectionState: ConnectionState
  processState: ProcessState
  renderItems: RenderItem[]
  messages: ConversationMessage[]
  reasoningBlocks: ReasoningBlock[]
  tools: ToolActivity[]
  pendingApprovals: ApprovalRequest[]
  deferredMessages: DeferredMessage[]
  queue: ProcessQueueSummary
  changedFiles: ChangedFile[]
  contextUsage?: ContextUsagePayload
  model?: string
  availableModels: string[]
  availableModelOptions: RuntimeModelOption[]
  slashCommands: string[]
  permissionMode?: string
  modeVersion?: number
  activeRunId?: string
  lastCompletedRunId?: string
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
  renderItems: [],
  messages: [],
  reasoningBlocks: [],
  tools: [],
  pendingApprovals: [],
  deferredMessages: [],
  queue: {
    processState: "idle",
    activeRunId: null,
    queuedCount: 0,
    queuedRunIds: [],
    updatedAt: null,
  },
  changedFiles: [],
  availableModels: [],
  availableModelOptions: [],
  slashCommands: [],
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

  switch (event.type as AgentEventType) {
    case "connected":
    case "session.state": {
      const connectedPayload = toRecord(event.payload)
      const snapshot = toRecord(connectedPayload?.snapshot)
      const defaults = toRecord(snapshot?.defaults)
      const processStateFromSnapshot = toProcessState(snapshot?.processState)
      const slashCommands = arrayOfStrings(snapshot?.slashCommands) ?? next.slashCommands
      const availableModels = arrayOfStrings(snapshot?.availableModels) ?? next.availableModels
      const availableModelOptions = arrayOfModelOptions(snapshot?.availableModelOptions) ?? next.availableModelOptions
      const model = stringOrUndefined(defaults?.model) ?? next.model
      const permissionMode = stringOrUndefined(defaults?.permissionMode) ?? next.permissionMode
      const modeVersion = numberOrUndefined(snapshot?.modeVersion) ?? next.modeVersion
      return {
        ...next,
        connectionState: "connected" as const,
        processState: processStateFromSnapshot ?? "idle",
        model,
        availableModels,
        availableModelOptions,
        slashCommands,
        permissionMode,
        modeVersion,
        composerDisabled: false,
        takeoverMessage: undefined,
        errorMessage: undefined,
      }
    }
    case "mode-change":
      return mergeModeChange(next, event)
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
        renderItems: appendReasoningRenderItem(next.renderItems, event),
        processState: "running",
      }
    case "message.user":
      return {
        ...next,
        messages: appendMessage(next.messages, event, "user"),
        renderItems: appendUserRenderItem(next.renderItems, event),
      }
    case "assistant.delta":
      return {
        ...next,
        messages: appendAssistantDelta(next.messages, event),
        renderItems: appendAssistantDeltaRenderItem(next.renderItems, event),
        processState: "running",
        waitingForAssistant: false,
      }
    case "assistant.message":
      return {
        ...next,
        messages: finalizeAssistantMessage(next.messages, event),
        renderItems: finalizeAssistantRenderItem(next.renderItems, event),
        waitingForAssistant: false,
      }
    case "tool.started":
      return {
        ...next,
        tools: appendToolStarted(next.tools, event),
        renderItems: appendToolCallRenderItem(next.renderItems, event),
      }
    case "tool.output":
      return {
        ...next,
        tools: appendToolOutput(next.tools, event),
        renderItems: appendToolResultRenderItem(next.renderItems, event),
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
    case "queue_changed":
      return mergeQueueChanged(next, event)
    case "status":
      return mergeStatus(next, event)
    case "error": {
      const message = errorMessage(event)
      return {
        ...next,
        processState: "failed",
        errorMessage: message,
        waitingForAssistant: false,
        renderItems: appendSystemRenderItem(next.renderItems, event, message, "error"),
      }
    }
    case "turn.completed": {
      const completed = mergeStatus(next, event)
      return {
        ...completed,
        activeRunId: undefined,
        lastCompletedRunId: event.runId ?? completed.lastCompletedRunId,
        processState: "idle",
        messages: completed.messages.map((message) => ({ ...message, streaming: false })),
        reasoningBlocks: completed.reasoningBlocks.map((block) => ({ ...block, streaming: false })),
        renderItems: completed.renderItems.map((item) => (item.streaming ? { ...item, streaming: false } : item)),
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
    case "browser.takeover": {
      const takeoverMessage = "该项目已在另一个浏览器中打开"
      return {
        ...next,
        connectionState: "closed",
        processState: "terminated",
        composerDisabled: true,
        waitingForAssistant: false,
        takeoverMessage,
        messages: appendSystemMessage(next.messages, event, takeoverMessage),
        renderItems: appendSystemRenderItem(next.renderItems, event, takeoverMessage, "warning"),
      }
    }
    default:
      return appendUnknownRenderItem(next, event)
  }
}

export function reduceAgentEvents(events: AgentEventEnvelope[]): SessionRuntimeState {
  return events
    .slice()
    .sort((left, right) => left.seq - right.seq)
    .reduce((state, event) => reduceAgentEvent(state, event), initialSessionRuntimeState)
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

function appendUserRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as MessagePayload
  const text = payload.text ?? payload.content ?? ""
  if (!text) {
    return items
  }
  return [
    ...items,
    {
      id: payload.messageId ?? `render-user-${event.seq}`,
      type: "text",
      role: "user",
      text,
      runId: event.runId,
      timestamp: event.timestamp,
      streaming: false,
    },
  ]
}

function appendAssistantDeltaRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as MessagePayload
  const text = payload.text ?? payload.content ?? ""
  if (!text) {
    return items
  }

  const streamingIndex = findLastIndex(
    items,
    (item) => item.type === "text" && item.role === "assistant" && item.runId === event.runId && item.streaming === true,
  )
  const canAppendToLast = streamingIndex >= 0 && streamingIndex === items.length - 1
  if (canAppendToLast) {
    return items.map((item, index) =>
      index === streamingIndex && item.type === "text" && item.role === "assistant"
        ? {
            ...item,
            text: item.text + text,
            streaming: true,
          }
        : item,
    )
  }

  const normalizedItems =
    streamingIndex >= 0
      ? items.map((item, index) => (index === streamingIndex ? { ...item, streaming: false } : item))
      : items
  return [
    ...normalizedItems,
    {
      id: payload.messageId ?? `render-assistant-${event.runId ?? "run"}-${event.seq}`,
      type: "text",
      role: "assistant",
      text,
      runId: event.runId,
      timestamp: event.timestamp,
      streaming: true,
    },
  ]
}

function finalizeAssistantRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as MessagePayload
  const text = payload.text ?? payload.content ?? ""
  const existingIndex = findLastIndex(
    items,
    (item) => item.type === "text" && item.role === "assistant" && item.runId === event.runId && item.streaming === true,
  )
  if (existingIndex < 0) {
    const appended = appendAssistantDeltaRenderItem(items, event)
    const appendedIndex = findLastIndex(
      appended,
      (item) => item.type === "text" && item.role === "assistant" && item.runId === event.runId && item.streaming === true,
    )
    if (appendedIndex < 0) {
      return appended
    }
    return appended.map((item, index) =>
      index === appendedIndex && item.type === "text" && item.role === "assistant"
        ? {
            ...item,
            id: payload.messageId ?? item.id,
            text: text || item.text,
            streaming: false,
          }
        : item,
    )
  }
  return items.map((item, index) =>
    index === existingIndex && item.type === "text" && item.role === "assistant"
      ? {
          ...item,
          id: payload.messageId ?? item.id,
          text: text || item.text,
          streaming: false,
        }
      : item,
  )
}

function appendReasoningRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as ReasoningPayload
  const text = payload.text ?? payload.content ?? ""
  const id = payload.blockId ?? `render-thinking-${event.runId ?? event.seq}`
  const existingIndex = items.findIndex((item) => item.type === "thinking" && item.id === id)
  if (existingIndex < 0) {
    return [
      ...items,
      {
        id,
        type: "thinking",
        text,
        runId: event.runId,
        timestamp: event.timestamp,
        streaming: true,
      },
    ]
  }
  return items.map((item, index) =>
    index === existingIndex && item.type === "thinking"
      ? {
          ...item,
          text: item.text + text,
          streaming: true,
        }
      : item,
  )
}

function appendToolCallRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as ToolPayload
  const toolCallId = payload.toolCallId ?? `tool-${event.seq}`
  const existingIndex = items.findIndex((item) => item.type === "tool_call" && item.toolCallId === toolCallId)
  if (existingIndex < 0) {
    return [
      ...items,
      {
        id: `tool-call-${toolCallId}`,
        type: "tool_call",
        toolCallId,
        name: payload.name ?? "tool",
        input: payload.input,
        status: "running",
        runId: event.runId,
        timestamp: event.timestamp,
      },
    ]
  }
  return items.map((item, index) =>
    index === existingIndex && item.type === "tool_call"
      ? {
          ...item,
          name: payload.name ?? item.name,
          input: payload.input ?? item.input,
          status: "running",
        }
      : item,
  )
}

function appendToolResultRenderItem(items: RenderItem[], event: AgentEventEnvelope): RenderItem[] {
  const payload = event.payload as ToolPayload
  const toolCallId = payload.toolCallId ?? `tool-${event.seq}`
  const next = items.map((item) =>
    item.type === "tool_call" && item.toolCallId === toolCallId
      ? {
          ...item,
          status: "completed" as const,
        }
      : item,
  )
  return [
    ...next,
    {
      id: `tool-result-${toolCallId}-${event.seq}`,
      type: "tool_result",
      toolCallId,
      name: payload.name ?? "tool",
      output: payload.output,
      runId: event.runId,
      timestamp: event.timestamp,
      streaming: false,
    },
  ]
}

function appendSystemRenderItem(
  items: RenderItem[],
  event: AgentEventEnvelope,
  text: string,
  level: "info" | "warning" | "error",
): RenderItem[] {
  const id = `render-system-${event.type}-${event.seq}`
  if (items.some((item) => item.id === id)) {
    return items
  }
  return [
    ...items,
    {
      id,
      type: "system",
      text,
      level,
      timestamp: event.timestamp,
      runId: event.runId,
      streaming: false,
    },
  ]
}

function appendUnknownRenderItem(state: SessionRuntimeState, event: AgentEventEnvelope): SessionRuntimeState {
  const known = isKnownEventType(event.type)
  if (known) {
    return state
  }
  return {
    ...state,
    renderItems: [
      ...state.renderItems,
      {
        id: `unknown-${event.seq}-${event.type}`,
        type: "unknown",
        eventType: event.type,
        rawPayload: event.payload,
        runId: event.runId,
        timestamp: event.timestamp,
      },
    ],
  }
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
  if (!text) {
    return messages
  }

  const streamingIndex = findLastIndex(
    messages,
    (message) => message.role === "assistant" && message.runId === event.runId && message.streaming === true,
  )
  const canAppendToLast = streamingIndex >= 0 && streamingIndex === messages.length - 1
  if (canAppendToLast) {
    return messages.map((message, index) => (index === streamingIndex ? { ...message, text: message.text + text } : message))
  }

  const normalizedMessages =
    streamingIndex >= 0
      ? messages.map((message, index) => (index === streamingIndex ? { ...message, streaming: false } : message))
      : messages
  return [
    ...normalizedMessages,
    {
      id: payload.messageId ?? `assistant-${event.runId ?? "run"}-${event.seq}`,
      role: "assistant" as const,
      text,
      runId: event.runId,
      streaming: true,
    },
  ]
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
  const existingIndex = findLastIndex(
    messages,
    (message) => message.role === "assistant" && message.runId === event.runId && message.streaming === true,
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
  const id = payload.toolCallId ?? `tool-${event.seq}`
  const existing = tools.some((tool) => tool.id === id)
  if (!existing) {
    return [
      ...tools,
      {
        id,
        runId: event.runId,
        name: payload.name ?? "tool",
        status: "running" as const,
      },
    ]
  }

  return tools.map((tool) =>
    tool.id === id
      ? {
          ...tool,
          name: payload.name ?? tool.name,
          status: "running" as const,
        }
      : tool,
  )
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

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (predicate(items[i] as T)) {
      return i
    }
  }
  return -1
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
      runId: event.runId,
      source: payload.source,
      gitStatus: payload.gitStatus,
      sizeBytes: payload.sizeBytes,
      modifiedAt: payload.modifiedAt,
      lastSeenAt: event.timestamp,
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

function mergeQueueChanged(state: SessionRuntimeState, event: AgentEventEnvelope): SessionRuntimeState {
  const payload = event.payload as QueueChangedPayload
  const processState = toProcessState(payload.processState) ?? state.processState
  return {
    ...state,
    processState,
    activeRunId: payload.activeRunId ?? undefined,
    queue: {
      processState,
      activeRunId: payload.activeRunId ?? null,
      queuedCount: payload.queuedCount ?? state.queue.queuedCount,
      queuedRunIds: payload.queuedRunIds ?? state.queue.queuedRunIds,
      updatedAt: payload.updatedAt ?? state.queue.updatedAt,
    },
  }
}

function mergeStatus(state: SessionRuntimeState, event: AgentEventEnvelope): SessionRuntimeState {
  const payload = event.payload as StatusPayload
  const nextProcessState = payload.processState ?? state.processState
  return {
    ...state,
    model: payload.model ?? state.model,
    availableModels: payload.availableModels ?? state.availableModels,
    availableModelOptions: payload.availableModelOptions ?? state.availableModelOptions,
    slashCommands: payload.slashCommands ?? state.slashCommands,
    contextUsage: payload.context ?? state.contextUsage,
    permissionMode: payload.permissionMode ?? state.permissionMode,
    modeVersion: numberOrUndefined(payload.modeVersion) ?? state.modeVersion,
    processState: nextProcessState,
    waitingForAssistant:
      nextProcessState === "idle" || nextProcessState === "failed" || nextProcessState === "terminated"
        ? false
        : state.waitingForAssistant,
  }
}

function mergeModeChange(state: SessionRuntimeState, event: AgentEventEnvelope): SessionRuntimeState {
  const payload = event.payload as StatusPayload
  const incomingModeVersion = numberOrUndefined(payload.modeVersion)
  if (incomingModeVersion !== undefined && state.modeVersion !== undefined && incomingModeVersion < state.modeVersion) {
    return state
  }
  return {
    ...state,
    permissionMode: payload.permissionMode ?? state.permissionMode,
    modeVersion: incomingModeVersion ?? state.modeVersion,
    processState: toProcessState(payload.processState) ?? state.processState,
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

function numberOrUndefined(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function toProcessState(value: unknown): ProcessState | undefined {
  if (
    value === "idle" ||
    value === "queued" ||
    value === "running" ||
    value === "waiting_approval" ||
    value === "interrupting" ||
    value === "cancelling" ||
    value === "failed" ||
    value === "terminated"
  ) {
    return value
  }
  return undefined
}

function arrayOfStrings(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }
  return value.filter((item): item is string => typeof item === "string")
}

function arrayOfModelOptions(value: unknown): RuntimeModelOption[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }
  const result = value
    .map((item) => toRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item.id === "string"))
    .map((item) => ({
      id: String(item.id),
      ...(typeof item.label === "string" ? { label: item.label } : {}),
      ...(typeof item.provider === "string" ? { provider: item.provider } : {}),
      ...(typeof item.runnerMode === "string" ? { runnerMode: item.runnerMode } : {}),
    }))
  return result.length > 0 ? result : []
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

function isKnownEventType(type: string): type is AgentEventType {
  return (
    type === "connected" ||
    type === "session.state" ||
    type === "turn.started" ||
    type === "message.user" ||
    type === "assistant.delta" ||
    type === "assistant.message" ||
    type === "reasoning.delta" ||
    type === "tool.started" ||
    type === "tool.output" ||
    type === "file_changed" ||
    type === "approval.requested" ||
    type === "approval.resolved" ||
    type === "queue_changed" ||
    type === "deferred_queue_changed" ||
    type === "status" ||
    type === "error" ||
    type === "turn.completed" ||
    type === "heartbeat" ||
    type === "replay_gap" ||
    type === "browser.takeover"
  )
}

export const AGENT_EVENT_TYPES = [
  "connected",
  "session_started",
  "run_started",
  "user_message",
  "assistant_delta",
  "assistant_message",
  "reasoning",
  "tool_started",
  "tool_output",
  "file_changed",
  "approval_requested",
  "approval_resolved",
  "deferred_queue_changed",
  "status",
  "error",
  "complete",
  "heartbeat",
  "replay_gap",
  "browser_takeover",
] as const

export type AgentEventType = (typeof AGENT_EVENT_TYPES)[number]

export interface AgentEventEnvelope<TPayload = unknown> {
  seq: number
  sessionId: string
  runId?: string
  type: AgentEventType
  timestamp: string
  payload: TPayload
}

export interface ConnectedPayload {
  snapshot?: unknown
}

export interface MessagePayload {
  messageId?: string
  text?: string
  content?: string
  role?: "user" | "assistant"
}

export interface ReasoningPayload {
  blockId?: string
  text?: string
  content?: string
}

export interface ToolPayload {
  toolCallId?: string
  name?: string
  input?: unknown
  output?: string
}

export interface FileChangedPayload {
  path?: string
  changeType?: "created" | "updated" | "deleted"
}

export interface ApprovalPayload {
  approvalId?: string
  title?: string
  body?: string
}

export interface DeferredQueuePayload {
  count?: number
  messages?: Array<{ id: string; text: string }>
}

export interface ErrorPayload {
  code?: string
  message?: string
}

export interface ContextUsagePayload {
  usedTokens?: number
  totalTokens?: number
  remainingTokens?: number
  remainingPercent?: number
  source: "provider" | "estimated" | "unknown"
}

export interface StatusPayload {
  model?: string
  availableModels?: string[]
  context?: ContextUsagePayload
  permissionMode?: string
}

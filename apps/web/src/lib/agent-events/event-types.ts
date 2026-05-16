export const AGENT_EVENT_TYPES = [
  "connected",
  "session.state",
  "mode-change",
  "turn.started",
  "message.user",
  "assistant.delta",
  "assistant.message",
  "reasoning.delta",
  "tool.started",
  "tool.output",
  "file_changed",
  "approval.requested",
  "approval.resolved",
  "queue_changed",
  "deferred_queue_changed",
  "status",
  "error",
  "turn.completed",
  "heartbeat",
  "replay_gap",
  "browser.takeover",
] as const

export type AgentEventType = (typeof AGENT_EVENT_TYPES)[number]
export type AgentEventName = AgentEventType | (string & {})

export interface AgentEventEnvelope<TPayload = unknown> {
  seq: number
  sessionId: string
  runId?: string
  type: AgentEventName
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
  source?: "provider" | "observer" | "git_status"
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown"
  sizeBytes?: number
  modifiedAt?: string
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

export interface QueueChangedPayload {
  processState?: string
  activeRunId?: string | null
  queuedCount?: number
  queuedRunIds?: string[]
  updatedAt?: string
}

export interface ErrorPayload {
  code?: string
  message?: string
}

export interface ContextUsagePayload {
  usedTokens?: number
  totalTokens?: number
  remainingTokens?: number
  usedPercent?: number
  remainingPercent?: number
  source: "provider" | "estimated" | "unknown"
}

export interface RuntimeModelOption {
  id: string
  label?: string
  provider?: string
  runnerMode?: string
}

export interface StatusPayload {
  model?: string
  availableModels?: string[]
  availableModelOptions?: RuntimeModelOption[]
  context?: ContextUsagePayload
  permissionMode?: string
  modeVersion?: number
  slashCommands?: string[]
  processState?: "idle" | "queued" | "running" | "waiting_approval" | "interrupting" | "cancelling" | "failed" | "terminated"
}

export type RenderItemType = "text" | "thinking" | "tool_call" | "tool_result" | "system" | "session_setup" | "unknown"

interface BaseRenderItem {
  id: string
  type: RenderItemType
  runId?: string
  timestamp: string
  streaming?: boolean
}

export interface RenderItemText extends BaseRenderItem {
  type: "text"
  role: "user" | "assistant"
  text: string
}

export interface RenderItemThinking extends BaseRenderItem {
  type: "thinking"
  text: string
}

export interface RenderItemToolCall extends BaseRenderItem {
  type: "tool_call"
  toolCallId: string
  name: string
  input?: unknown
  status: "running" | "completed"
}

export interface RenderItemToolResult extends BaseRenderItem {
  type: "tool_result"
  toolCallId: string
  name: string
  output?: string
}

export interface RenderItemSystem extends BaseRenderItem {
  type: "system"
  text: string
  level?: "info" | "warning" | "error"
}

export interface RenderItemSessionSetup extends BaseRenderItem {
  type: "session_setup"
  sessionId: string
  model?: string
  permissionMode?: string
  processState?: string
}

export interface RenderItemUnknown extends BaseRenderItem {
  type: "unknown"
  eventType: string
  rawPayload: unknown
}

export type RenderItem =
  | RenderItemText
  | RenderItemThinking
  | RenderItemToolCall
  | RenderItemToolResult
  | RenderItemSystem
  | RenderItemSessionSetup
  | RenderItemUnknown

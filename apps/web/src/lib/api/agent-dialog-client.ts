import type { AgentEventEnvelope } from "@/lib/agent-events/event-types"

export interface SendAgentMessageResult {
  accepted: boolean
  runId?: string
  queuedPosition?: number
  effective?: {
    model: string
    permissionMode: string
    thinkingEnabled: boolean
  }
}

export interface InterruptAgentRunResult {
  interrupted: boolean
  runId?: string
  reason?: string
}

export interface SendAgentMessageInput {
  messageId?: string
  input: {
    text: string
    attachments?: unknown[]
  }
  overrides?: {
    model?: string
    permissionMode?: "default" | "acceptEdits" | "plan" | "bypassPermissions"
    thinkingEnabled?: boolean
  }
  client?: {
    browserClientId?: string
  }
}

export async function sendAgentMessage(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  message: SendAgentMessageInput
}): Promise<SendAgentMessageResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(input.message),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `消息发送失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<SendAgentMessageResult>
}

export async function interruptAgentRun(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
}): Promise<InterruptAgentRunResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/interrupt`,
    {
      method: "POST",
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `中断失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<InterruptAgentRunResult>
}

export function createAgentEventSource(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  browserClientId: string
}) {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/events/stream`,
  )
  url.searchParams.set("browserClientId", input.browserClientId)
  return new EventSource(url)
}

export function parseAgentEvent(raw: MessageEvent<string>): AgentEventEnvelope {
  return JSON.parse(raw.data) as AgentEventEnvelope
}

function trimTrailingSlash(value: string) {
  return value.replace(/\/$/, "")
}

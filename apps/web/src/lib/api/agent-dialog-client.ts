import type { AgentEventEnvelope } from "@/lib/agent-events/event-types"

export interface SendAgentMessageResult {
  accepted: boolean
  queued?: boolean
  messageId?: string
}

export async function sendAgentMessage(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  text: string
}): Promise<SendAgentMessageResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/messages`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ text: input.text }),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `消息发送失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<SendAgentMessageResult>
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

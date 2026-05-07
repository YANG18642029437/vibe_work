export type AgentEventType =
  | "connected"
  | "session_started"
  | "run_started"
  | "user_message"
  | "assistant_delta"
  | "assistant_message"
  | "tool_started"
  | "tool_output"
  | "file_changed"
  | "approval_requested"
  | "approval_resolved"
  | "deferred_queue_changed"
  | "status"
  | "error"
  | "complete"
  | "heartbeat"
  | "replay_gap"
  | "browser_takeover";

export interface AgentEventEnvelope {
  seq: number;
  sessionId: string;
  runId?: string;
  type: AgentEventType;
  timestamp: string;
  payload: unknown;
}

export function createEvent(input: Omit<AgentEventEnvelope, "seq" | "timestamp">): Omit<AgentEventEnvelope, "seq"> {
  return {
    ...input,
    timestamp: new Date().toISOString()
  };
}

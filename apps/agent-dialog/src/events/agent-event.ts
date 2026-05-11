export type AgentEventType =
  | "connected"
  | "mode-change"
  | "session.state"
  | "turn.started"
  | "message.user"
  | "assistant.delta"
  | "assistant.message"
  | "reasoning.delta"
  | "tool.started"
  | "tool.output"
  | "file_changed"
  | "approval.requested"
  | "approval.resolved"
  | "queue_changed"
  | "deferred_queue_changed"
  | "status"
  | "error"
  | "turn.completed"
  | "heartbeat"
  | "replay_gap"
  | "browser.takeover";

export interface AgentEventEnvelope {
  seq: number;
  sessionId: string;
  runId?: string;
  type: AgentEventType;
  timestamp: string;
  payload: unknown;
}

export interface FileChangedPayload {
  path: string;
  changeType?: "created" | "updated" | "deleted";
  source?: "provider" | "observer" | "git_status";
  gitStatus?: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown";
  sizeBytes?: number;
  modifiedAt?: string;
}

export interface QueueChangedPayload {
  processState: string;
  activeRunId?: string | null;
  queuedCount: number;
  queuedRunIds: string[];
  updatedAt: string;
}

export function createEvent(input: Omit<AgentEventEnvelope, "seq" | "timestamp">): Omit<AgentEventEnvelope, "seq"> {
  return {
    ...input,
    timestamp: new Date().toISOString()
  };
}

export type ProcessState = "idle" | "queued" | "running" | "waiting_approval" | "cancelling" | "failed";
export type RunStatus =
  | "queued"
  | "running"
  | "waiting_approval"
  | "completed"
  | "interrupted"
  | "cancelled"
  | "timeout"
  | "failed";

export interface ProcessQueueItem {
  runId: string;
  messageId: string;
  textPreview: string;
  status: Extract<RunStatus, "queued">;
  queuedAt: string;
  position: number;
}

export interface ActiveRunSnapshot {
  runId: string;
  messageId: string;
  status: Extract<RunStatus, "running" | "waiting_approval">;
  startedAt: string;
  deadlineAt?: string;
}

export interface LastRunSnapshot {
  runId: string;
  messageId: string;
  status: Exclude<RunStatus, "queued" | "running" | "waiting_approval">;
  finishedAt: string;
  reason?: string;
}

export interface ProcessQueueSnapshot {
  processState: ProcessState;
  activeRun: ActiveRunSnapshot | null;
  queuedCount: number;
  queuedMessages: ProcessQueueItem[];
  lastRun: LastRunSnapshot | null;
  updatedAt: string;
}

export function buildQueueSnapshot(input: Omit<ProcessQueueSnapshot, "queuedCount">): ProcessQueueSnapshot {
  return {
    ...input,
    queuedCount: input.queuedMessages.length,
    queuedMessages: input.queuedMessages.map((message, index) => ({ ...message, position: index }))
  };
}

export function cancelQueuedRun(
  queuedMessages: ProcessQueueItem[],
  runId: string,
  activeRun: ActiveRunSnapshot | null
):
  | { cancelled: true; queuedMessages: ProcessQueueItem[]; cancelledRun: ProcessQueueItem }
  | { cancelled: false; reason: "ACTIVE_RUN_REQUIRES_INTERRUPT" | "RUN_NOT_FOUND" } {
  if (activeRun?.runId === runId) {
    return { cancelled: false, reason: "ACTIVE_RUN_REQUIRES_INTERRUPT" };
  }
  const cancelledRun = queuedMessages.find((message) => message.runId === runId);
  if (!cancelledRun) {
    return { cancelled: false, reason: "RUN_NOT_FOUND" };
  }
  return {
    cancelled: true,
    cancelledRun,
    queuedMessages: queuedMessages
      .filter((message) => message.runId !== runId)
      .map((message, index) => ({ ...message, position: index }))
  };
}

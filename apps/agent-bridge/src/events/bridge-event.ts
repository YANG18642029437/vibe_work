import type { BridgeProviderName, BridgeRunnerMode } from "../config.js";

export type BridgeSessionStatus = "starting" | "ready" | "running" | "disconnected" | "failed" | "terminated";
export type BridgeEventType = BridgeEvent["type"];

export interface BridgeEventBase {
  timestamp: string;
}

export interface BridgeSessionEventBase extends BridgeEventBase {
  sessionId: string;
}

export interface BridgeRunEventBase extends BridgeSessionEventBase {
  runId: string;
}

export interface BridgeToolResult {
  stdout?: string;
  stderr?: string;
  output?: string;
  exitCode?: number;
  durationMs?: number;
  truncated?: boolean;
  raw?: unknown;
}

export interface BridgeFilePatch {
  patch?: string;
  diffText?: string;
  summary?: string;
}

export type BridgeEvent =
  | ({ type: "connected"; status: BridgeSessionStatus } & BridgeSessionEventBase)
  | ({
      type: "session_started";
      externalSessionId?: string;
      provider: BridgeProviderName;
      runnerMode: BridgeRunnerMode;
    } & BridgeSessionEventBase)
  | ({ type: "user_message"; text: string; messageId: string } & BridgeRunEventBase)
  | ({ type: "run_started" } & BridgeRunEventBase)
  | ({ type: "assistant_delta"; text: string } & BridgeRunEventBase)
  | ({ type: "assistant_message"; text: string } & BridgeRunEventBase)
  | ({ type: "reasoning"; text: string } & BridgeRunEventBase)
  | ({ type: "tool_started"; toolCallId: string; toolName: string; input: unknown } & BridgeRunEventBase)
  | ({ type: "tool_output"; toolCallId: string; toolName: string; result: BridgeToolResult; isError?: boolean } & BridgeRunEventBase)
  | ({
      type: "file_changed";
      toolCallId?: string;
      path: string;
      changeType: "add" | "update" | "delete";
    } & BridgeFilePatch &
      BridgeRunEventBase)
  | ({ type: "approval_requested"; approvalId: string; toolName: string; input: unknown } & BridgeRunEventBase)
  | ({ type: "status"; status: BridgeSessionStatus; message?: string } & BridgeSessionEventBase)
  | ({ type: "error"; runId?: string; message: string; code?: string } & BridgeSessionEventBase)
  | ({ type: "complete"; runId?: string; externalSessionId?: string } & BridgeSessionEventBase)
  | ({ type: "heartbeat" } & BridgeEventBase);

export interface SequencedBridgeEvent<TEvent extends BridgeEvent = BridgeEvent> {
  seq: number;
  id: string;
  event: TEvent;
}

export function nowIso(): string {
  return new Date().toISOString();
}

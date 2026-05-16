import type { AgentEventEnvelope } from "../events/agent-event";
import type { ResolvedUploadedFile } from "../uploads/uploaded-file";

export type ProviderName = "codex" | "claude" | "fake";
export type RunnerMode = "codex_app_server" | "claude_sdk" | "fake";
export type PermissionMode = "default" | "acceptEdits" | "plan" | "bypassPermissions";
export type ProviderApprovalDecision = "approved" | "denied";

export interface ProviderApprovalRequest {
  title: string;
  body?: string;
  kind?: "command_execution" | "file_change" | "other";
  metadata?: Record<string, unknown>;
}

export interface RuntimeDefaults {
  model: string;
  permissionMode: PermissionMode;
  thinkingEnabled: boolean;
}

export interface RuntimeOverrides {
  model?: string;
  permissionMode?: PermissionMode;
  thinkingEnabled?: boolean;
}

export interface ProviderUserMessage {
  messageId: string;
  text: string;
  runId: string;
  sessionId: string;
  externalSessionId?: string | null;
  workspacePath: string;
  stateRoot?: string;
  workspaceSystemPrompt?: string;
  model?: string;
  permissionMode?: PermissionMode;
  thinkingEnabled?: boolean;
  attachments?: ResolvedUploadedFile[];
  browserClientId?: string;
  abortSignal?: AbortSignal;
  requestApproval?: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>;
}

export interface ProviderAdapter {
  name: ProviderName;
  runnerMode: RunnerMode;
  run(input: ProviderUserMessage): AsyncGenerator<Omit<AgentEventEnvelope, "seq">>;
}

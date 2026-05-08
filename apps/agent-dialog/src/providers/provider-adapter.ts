import type { AgentEventEnvelope } from "../events/agent-event";

export type ProviderName = "codex" | "claude" | "fake";
export type RunnerMode = "codex_app_server" | "claude_sdk" | "fake";
export type PermissionMode = "default" | "acceptEdits" | "plan" | "bypassPermissions";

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
  model?: string;
  permissionMode?: PermissionMode;
  thinkingEnabled?: boolean;
  attachments?: unknown[];
  browserClientId?: string;
  abortSignal?: AbortSignal;
}

export interface ProviderAdapter {
  name: ProviderName;
  runnerMode: RunnerMode;
  run(input: ProviderUserMessage): AsyncGenerator<Omit<AgentEventEnvelope, "seq">>;
}

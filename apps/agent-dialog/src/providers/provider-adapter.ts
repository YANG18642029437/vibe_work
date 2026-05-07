import type { AgentEventEnvelope } from "../events/agent-event";

export type ProviderName = "codex" | "claude" | "fake";
export type RunnerMode = "codex_exec" | "codex_app_server" | "claude_sdk" | "fake";

export interface ProviderUserMessage {
  messageId: string;
  text: string;
  runId: string;
  sessionId: string;
  workspacePath: string;
}

export interface ProviderAdapter {
  name: ProviderName;
  runnerMode: RunnerMode;
  run(input: ProviderUserMessage): AsyncGenerator<Omit<AgentEventEnvelope, "seq">>;
}

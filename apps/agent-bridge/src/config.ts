export type BridgeProviderName = "codex" | "claude";
export type BridgeRunnerMode = "codex_exec_resume" | "codex_app_server" | "claude_sdk";

export interface AgentBridgeConfig {
  port: number;
  host: string;
  workspacePath: string;
  transcriptPath: string;
  defaultProvider: BridgeProviderName;
  defaultRunnerMode: BridgeRunnerMode;
  defaultModel?: string;
  codexCommand?: string;
  bridgeToken?: string;
  includeRawEvents: boolean;
  allowDangerousCodexBypass: boolean;
}

function readInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readProvider(value: string | undefined): BridgeProviderName {
  return value === "claude" ? "claude" : "codex";
}

function readRunnerMode(value: string | undefined, provider: BridgeProviderName): BridgeRunnerMode {
  if (value === "codex_app_server" || value === "claude_sdk" || value === "codex_exec_resume") {
    return value;
  }
  return provider === "claude" ? "claude_sdk" : "codex_exec_resume";
}

function readBoolean(value: string | undefined): boolean {
  return value === "1" || value?.toLowerCase() === "true";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentBridgeConfig {
  const defaultProvider = readProvider(env.AGENT_BRIDGE_DEFAULT_PROVIDER);
  return {
    port: readInteger(env.AGENT_BRIDGE_PORT, 8787),
    host: env.AGENT_BRIDGE_HOST ?? "0.0.0.0",
    workspacePath: env.AGENT_BRIDGE_WORKSPACE_PATH ?? "/workspace",
    transcriptPath: env.AGENT_BRIDGE_TRANSCRIPT_PATH ?? "/workspace/.agent-bridge/transcripts",
    defaultProvider,
    defaultRunnerMode: readRunnerMode(env.AGENT_BRIDGE_DEFAULT_RUNNER_MODE, defaultProvider),
    defaultModel: env.AGENT_BRIDGE_DEFAULT_MODEL,
    codexCommand: env.AGENT_BRIDGE_CODEX_COMMAND,
    bridgeToken: env.AGENT_BRIDGE_TOKEN,
    includeRawEvents: readBoolean(env.AGENT_BRIDGE_INCLUDE_RAW_EVENTS),
    allowDangerousCodexBypass: readBoolean(env.AGENT_BRIDGE_ALLOW_DANGEROUS_CODEX_BYPASS)
  };
}

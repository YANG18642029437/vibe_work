import { fileURLToPath } from "node:url";

export type PiAgentRunMode = "llm" | "rule-based" | "mock";
export type PiAgentRuntimeEngine = "local-shim" | "pi-mono-sdk";

export interface PiAgentConfig {
  host: string;
  port: number;
  mode: PiAgentRunMode;
  runtimeEngine: PiAgentRuntimeEngine;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey?: string;
  timeoutMs: number;
  controlPlaneBaseUrl: string;
  controlPlaneTimeoutMs: number;
  agentDir: string;
  resourceDir: string;
  transcriptDir: string;
}

const parseInteger = (value: string | undefined, fallback: number): number => {
  if (value === undefined || value.trim().length === 0) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseMode = (value: string | undefined): PiAgentRunMode => {
  if (value === "llm" || value === "rule-based" || value === "mock") {
    return value;
  }
  return "rule-based";
};

const parseRuntimeEngine = (value: string | undefined): PiAgentRuntimeEngine => {
  if (value === "pi-mono-sdk" || value === "local-shim") {
    return value;
  }
  return "local-shim";
};

const trimTrailingSlash = (value: string): string => (value.endsWith("/") ? value.slice(0, -1) : value);

const defaultResourceDir = fileURLToPath(new URL("../pi-resources", import.meta.url));

export const buildConfig = (env: Record<string, string | undefined> = process.env): PiAgentConfig => {
  const agentDir = env.PI_AGENT_DIR?.trim() || ".pi-bot";
  return {
    host: env.PI_AGENT_HOST ?? "0.0.0.0",
    port: parseInteger(env.PI_AGENT_PORT, 8357),
    mode: parseMode(env.PI_AGENT_MODE),
    runtimeEngine: parseRuntimeEngine(env.PI_AGENT_RUNTIME_ENGINE),
    provider: env.PI_AGENT_PROVIDER ?? "openai-compatible",
    model: env.PI_AGENT_MODEL ?? "codex",
    baseUrl: trimTrailingSlash(env.PI_AGENT_API_BASE_URL ?? env.PI_AGENT_PROVIDER_BASE_URL ?? "http://127.0.0.1:8317/v1"),
    apiKey: env.PI_AGENT_API_KEY,
    timeoutMs: parseInteger(env.PI_AGENT_TIMEOUT_MS, 15_000),
    controlPlaneBaseUrl: trimTrailingSlash(env.PI_AGENT_CONTROL_PLANE_BASE_URL ?? "http://127.0.0.1:8337"),
    controlPlaneTimeoutMs: parseInteger(env.PI_AGENT_CONTROL_PLANE_TIMEOUT_MS, 15_000),
    agentDir,
    resourceDir: env.PI_AGENT_RESOURCE_DIR?.trim() || defaultResourceDir,
    transcriptDir: env.PI_AGENT_TRANSCRIPT_DIR?.trim() || `${agentDir}/sessions/transcripts`
  };
};

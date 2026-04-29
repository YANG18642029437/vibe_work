export type PiAgentRunMode = "llm" | "rule-based" | "mock";

export interface PiAgentConfig {
  host: string;
  port: number;
  mode: PiAgentRunMode;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey?: string;
  timeoutMs: number;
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

const trimTrailingSlash = (value: string): string => (value.endsWith("/") ? value.slice(0, -1) : value);

export const buildConfig = (env: Record<string, string | undefined> = process.env): PiAgentConfig => ({
  host: env.PI_AGENT_HOST ?? "0.0.0.0",
  port: parseInteger(env.PI_AGENT_PORT, 8357),
  mode: parseMode(env.PI_AGENT_MODE),
  provider: env.PI_AGENT_PROVIDER ?? "openai-compatible",
  model: env.PI_AGENT_MODEL ?? "codex",
  baseUrl: trimTrailingSlash(env.PI_AGENT_API_BASE_URL ?? env.PI_AGENT_PROVIDER_BASE_URL ?? "http://127.0.0.1:8317/v1"),
  apiKey: env.PI_AGENT_API_KEY,
  timeoutMs: parseInteger(env.PI_AGENT_TIMEOUT_MS, 15_000),
  transcriptDir: env.PI_AGENT_TRANSCRIPT_DIR?.trim() || ".pi-bot/sessions/transcripts"
});

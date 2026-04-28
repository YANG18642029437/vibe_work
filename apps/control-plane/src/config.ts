export interface AppConfig {
  host: string;
  port: number;
  namespace: string;
  runtimePort: number;
  defaultRuntimeImage: string;
  sandboxReadyTimeoutMs: number;
  sandboxPollIntervalMs: number;
  defaultExecTimeoutMs: number;
  maxLogsLimit: number;
  defaultTTLSeconds: number;
  sandboxGcIntervalMs: number;
}

const readNumber = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

export const loadConfig = (): AppConfig => ({
  host: process.env.CONTROL_PLANE_HOST ?? "0.0.0.0",
  port: readNumber("CONTROL_PLANE_PORT", 8317),
  namespace: process.env.SANDBOX_NAMESPACE ?? "vibe-work",
  runtimePort: readNumber("RUNTIME_AGENT_PORT", 8080),
  defaultRuntimeImage: process.env.RUNTIME_AGENT_IMAGE ?? "vibe-work-runtime-agent:local",
  sandboxReadyTimeoutMs: readNumber("SANDBOX_READY_TIMEOUT_MS", 120_000),
  sandboxPollIntervalMs: readNumber("SANDBOX_POLL_INTERVAL_MS", 2_000),
  defaultExecTimeoutMs: readNumber("DEFAULT_EXEC_TIMEOUT_MS", 15_000),
  maxLogsLimit: readNumber("MAX_LOGS_LIMIT", 200),
  defaultTTLSeconds: readNumber("DEFAULT_TTL_SECONDS", 3600),
  sandboxGcIntervalMs: readNumber("SANDBOX_GC_INTERVAL_MS", 60_000)
});

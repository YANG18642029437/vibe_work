import type { ProviderName, RunnerMode } from "./providers/provider-adapter";

export interface AgentDialogGatewayModel {
  id: string;
  label?: string;
  provider?: ProviderName;
  runnerMode?: RunnerMode;
}

export interface AgentDialogGatewayConfig {
  enabled: boolean;
  baseUrl?: string;
  apiKey?: string;
  timeoutMs: number;
  models: AgentDialogGatewayModel[];
  anthropicBaseUrl?: string;
  anthropicAuthToken?: string;
  anthropicDefaultModel?: string;
}

export interface AgentDialogConfig {
  host: string;
  port: number;
  token?: string;
  gateway: AgentDialogGatewayConfig;
  activeRunTimeoutMs: number;
}

const DEFAULT_GATEWAY_TIMEOUT_MS = 60_000;

export function loadConfig(): AgentDialogConfig {
  const gatewayEnabled = parseBoolean(process.env.VIBE_WORK_LLM_GATEWAY_ENABLED, false);
  const gatewayBaseUrl = optionalTrimmed(process.env.VIBE_WORK_LLM_GATEWAY_BASE_URL);
  const gatewayApiKey = optionalTrimmed(process.env.VIBE_WORK_LLM_GATEWAY_API_KEY);
  const gatewayTimeoutMs = parsePositiveNumber(process.env.VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS, DEFAULT_GATEWAY_TIMEOUT_MS);

  if (gatewayEnabled && !gatewayBaseUrl) {
    throw new Error("VIBE_WORK_LLM_GATEWAY_BASE_URL is required when VIBE_WORK_LLM_GATEWAY_ENABLED=true");
  }
  if (gatewayEnabled && !gatewayApiKey) {
    throw new Error("VIBE_WORK_LLM_GATEWAY_API_KEY is required when VIBE_WORK_LLM_GATEWAY_ENABLED=true");
  }

  const anthropicBaseUrl =
    optionalTrimmed(process.env.VIBE_WORK_ANTHROPIC_BASE_URL) ??
    (gatewayEnabled ? gatewayBaseUrl : undefined);
  const anthropicAuthToken =
    optionalTrimmed(process.env.VIBE_WORK_ANTHROPIC_AUTH_TOKEN) ??
    (gatewayEnabled ? gatewayApiKey : undefined);
  const anthropicDefaultModel = optionalTrimmed(process.env.VIBE_WORK_ANTHROPIC_DEFAULT_MODEL);

  return {
    host: process.env.AGENT_DIALOG_HOST ?? "0.0.0.0",
    port: Number(process.env.AGENT_DIALOG_PORT ?? "8787"),
    token: process.env.AGENT_DIALOG_TOKEN || undefined,
    activeRunTimeoutMs: parseNonNegativeNumber(process.env.AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS, 0),
    gateway: {
      enabled: gatewayEnabled,
      ...(gatewayBaseUrl ? { baseUrl: gatewayBaseUrl } : {}),
      ...(gatewayApiKey ? { apiKey: gatewayApiKey } : {}),
      timeoutMs: gatewayTimeoutMs,
      models: parseGatewayModels(process.env.VIBE_WORK_LLM_GATEWAY_MODELS_JSON),
      ...(anthropicBaseUrl ? { anthropicBaseUrl } : {}),
      ...(anthropicAuthToken ? { anthropicAuthToken } : {}),
      ...(anthropicDefaultModel ? { anthropicDefaultModel } : {})
    }
  };
}

export function summarizeGatewayConfig(config: AgentDialogGatewayConfig) {
  return {
    enabled: config.enabled,
    baseUrl: config.baseUrl ?? null,
    timeoutMs: config.timeoutMs,
    modelCount: config.models.length,
    hasApiKey: !!config.apiKey,
    anthropicBaseUrl: config.anthropicBaseUrl ?? null,
    hasAnthropicAuthToken: !!config.anthropicAuthToken,
    anthropicDefaultModel: config.anthropicDefaultModel ?? null
  };
}

function parseGatewayModels(raw: string | undefined): AgentDialogGatewayModel[] {
  const source = optionalTrimmed(raw);
  if (!source) {
    return [];
  }

  try {
    const parsed = JSON.parse(source);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((value) => toGatewayModel(value))
      .filter((value): value is AgentDialogGatewayModel => value !== null);
  } catch {
    return [];
  }
}

function toGatewayModel(value: unknown): AgentDialogGatewayModel | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = optionalTrimmed(record.id);
  if (!id) {
    return null;
  }
  const label = optionalTrimmed(record.label);
  const provider = parseProvider(record.provider);
  const runnerMode = parseRunnerMode(record.runnerMode);
  return {
    id,
    ...(label ? { label } : {}),
    ...(provider ? { provider } : {}),
    ...(runnerMode ? { runnerMode } : {})
  };
}

function parseProvider(value: unknown): ProviderName | undefined {
  if (value === "codex" || value === "claude" || value === "fake") {
    return value;
  }
  return undefined;
}

function parseRunnerMode(value: unknown): RunnerMode | undefined {
  if (value === "codex_app_server" || value === "claude_sdk" || value === "fake") {
    return value;
  }
  return undefined;
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on") {
    return true;
  }
  if (normalized === "0" || normalized === "false" || normalized === "no" || normalized === "off") {
    return false;
  }
  return fallback;
}

function parsePositiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

function parseNonNegativeNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

function optionalTrimmed(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

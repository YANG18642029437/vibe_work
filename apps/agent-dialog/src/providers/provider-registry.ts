import type { AgentDialogGatewayConfig } from "../config";
import { CodexAppServerProvider } from "./codex-app-server-provider";
import { ClaudeProvider } from "./claude-provider";
import { FakeProvider } from "./fake-provider";
import type { ProviderAdapter, ProviderName, RunnerMode } from "./provider-adapter";

export interface ProviderRegistryOptions {
  gateway?: AgentDialogGatewayConfig;
}

export interface ProviderModelOption {
  id: string;
  label?: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
}

const DEFAULT_MODELS: Record<ProviderName, string[]> = {
  codex: ["default", "gpt-5.5", "gpt-5.4", "gpt-5.4-mini"],
  claude: ["default", "gpt-5.5", "deepseek-chat", "kimi-k2"],
  fake: ["default"]
};

export function resolveProvider(
  provider: ProviderName,
  runnerMode: RunnerMode,
  options: ProviderRegistryOptions = {}
): ProviderAdapter {
  if (provider === "codex" && runnerMode === "codex_app_server") {
    return new CodexAppServerProvider({
      gateway: options.gateway
    });
  }
  if (provider === "claude" && runnerMode === "claude_sdk") {
    return new ClaudeProvider({
      gateway: options.gateway
    });
  }
  return new FakeProvider();
}

export function resolveAvailableModels(
  provider: ProviderName,
  runnerMode: RunnerMode,
  options: ProviderRegistryOptions = {}
): string[] {
  return resolveAvailableModelOptions(provider, runnerMode, options).map((model) => model.id);
}

export function resolveAvailableModelOptions(
  provider: ProviderName,
  runnerMode: RunnerMode,
  options: ProviderRegistryOptions = {}
): ProviderModelOption[] {
  const configured = resolveConfiguredModelOptions(provider, runnerMode, options.gateway);
  if (configured.length > 0) {
    return configured;
  }
  return (DEFAULT_MODELS[provider] ?? ["default"]).map((id) => ({
    id,
    provider,
    runnerMode
  }));
}

function resolveConfiguredModelOptions(
  provider: ProviderName,
  runnerMode: RunnerMode,
  gateway?: AgentDialogGatewayConfig
): ProviderModelOption[] {
  if (!gateway || gateway.models.length === 0) {
    return [];
  }

  const result: ProviderModelOption[] = [];
  const seen = new Set<string>();
  for (const model of gateway.models) {
    if (model.provider && model.provider !== provider) {
      continue;
    }
    if (model.runnerMode && model.runnerMode !== runnerMode) {
      continue;
    }
    const id = model.id.trim();
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    result.push({
      id,
      ...(model.label ? { label: model.label } : {}),
      provider,
      runnerMode
    });
  }
  return result;
}

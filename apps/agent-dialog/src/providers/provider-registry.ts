import type { AgentDialogGatewayConfig } from "../config";
import { CodexAppServerProvider } from "./codex-app-server-provider";
import { ClaudeProvider } from "./claude-provider";
import { FakeProvider } from "./fake-provider";
import type { ProviderAdapter, ProviderName, RunnerMode } from "./provider-adapter";

export interface ProviderRegistryOptions {
  gateway?: AgentDialogGatewayConfig;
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
  const configured = resolveConfiguredModels(provider, runnerMode, options.gateway);
  if (configured.length > 0) {
    return configured;
  }
  return DEFAULT_MODELS[provider] ?? ["default"];
}

function resolveConfiguredModels(
  provider: ProviderName,
  runnerMode: RunnerMode,
  gateway?: AgentDialogGatewayConfig
): string[] {
  if (!gateway || gateway.models.length === 0) {
    return [];
  }

  const filtered = gateway.models.filter((model) => {
    if (model.provider && model.provider !== provider) {
      return false;
    }
    if (model.runnerMode && model.runnerMode !== runnerMode) {
      return false;
    }
    return true;
  });

  const ids = filtered.map((item) => item.id.trim()).filter((id) => id.length > 0);
  return Array.from(new Set(ids));
}

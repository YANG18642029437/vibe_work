import type { AgentDialogGatewayConfig, AgentDialogGatewayModel } from "../config";
import type { ProviderName, RunnerMode } from "./provider-adapter";
import { resolveAvailableModels } from "./provider-registry";

export interface ProviderModel {
  id: string;
  label?: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
}

export interface ProviderCapabilities {
  approval: boolean;
  interrupt: boolean;
  thinking: boolean;
  dynamicModel: boolean;
  slashCommands: boolean;
  attachments: boolean;
}

export interface ProviderCatalogItem {
  id: ProviderName;
  displayName: string;
  defaultRunnerMode: RunnerMode;
  installed: boolean;
  authenticated: boolean;
  enabled: boolean;
  defaultModel: string;
  models: ProviderModel[];
  capabilities: ProviderCapabilities;
  statusMessage: string | null;
}

export interface ProviderCatalogResponse {
  providers: ProviderCatalogItem[];
}

export interface ProviderCatalogOptions {
  gateway?: AgentDialogGatewayConfig;
}

const PROVIDERS: Array<{ id: ProviderName; displayName: string; defaultRunnerMode: RunnerMode }> = [
  { id: "codex", displayName: "Codex", defaultRunnerMode: "codex_app_server" },
  { id: "claude", displayName: "Claude", defaultRunnerMode: "claude_sdk" },
  { id: "fake", displayName: "Fake", defaultRunnerMode: "fake" }
];

const CAPABILITIES: Record<ProviderName, ProviderCapabilities> = {
  codex: {
    approval: true,
    interrupt: true,
    thinking: true,
    dynamicModel: true,
    slashCommands: false,
    attachments: false
  },
  claude: {
    approval: true,
    interrupt: true,
    thinking: true,
    dynamicModel: true,
    slashCommands: false,
    attachments: false
  },
  fake: {
    approval: true,
    interrupt: true,
    thinking: false,
    dynamicModel: false,
    slashCommands: false,
    attachments: false
  }
};

export function buildProviderCatalog(options: ProviderCatalogOptions = {}): ProviderCatalogResponse {
  return {
    providers: PROVIDERS.map((provider) => {
      const models = modelsFor(provider.id, provider.defaultRunnerMode, options.gateway);
      const status = providerStatus(provider.id, options.gateway);
      return {
        id: provider.id,
        displayName: provider.displayName,
        defaultRunnerMode: provider.defaultRunnerMode,
        installed: status.installed,
        authenticated: status.authenticated,
        enabled: status.enabled,
        defaultModel: models[0]?.id ?? "default",
        models,
        capabilities: CAPABILITIES[provider.id],
        statusMessage: status.statusMessage
      };
    })
  };
}

function modelsFor(provider: ProviderName, runnerMode: RunnerMode, gateway?: AgentDialogGatewayConfig): ProviderModel[] {
  const gatewayModels = (gateway?.models ?? [])
    .filter((model) => matchesProvider(model, provider, runnerMode))
    .map((model) => ({
      id: model.id,
      ...(model.label ? { label: model.label } : {}),
      provider,
      runnerMode
    }));

  if (gatewayModels.length > 0) {
    return dedupeModels(gatewayModels);
  }

  return resolveAvailableModels(provider, runnerMode, { gateway }).map((id) => ({
    id,
    provider,
    runnerMode
  }));
}

function matchesProvider(model: AgentDialogGatewayModel, provider: ProviderName, runnerMode: RunnerMode): boolean {
  if (model.provider && model.provider !== provider) {
    return false;
  }
  if (model.runnerMode && model.runnerMode !== runnerMode) {
    return false;
  }
  return true;
}

function dedupeModels(models: ProviderModel[]): ProviderModel[] {
  const seen = new Set<string>();
  const result: ProviderModel[] = [];
  for (const model of models) {
    if (seen.has(model.id)) {
      continue;
    }
    seen.add(model.id);
    result.push(model);
  }
  return result;
}

function providerStatus(provider: ProviderName, gateway?: AgentDialogGatewayConfig) {
  if (provider === "fake") {
    return { installed: true, authenticated: true, enabled: true, statusMessage: null };
  }
  if (gateway?.enabled) {
    if (!gateway.baseUrl) {
      return { installed: true, authenticated: false, enabled: false, statusMessage: "LLM gateway base URL is not configured" };
    }
    if (provider === "claude") {
      const authenticated = Boolean(gateway.anthropicAuthToken ?? gateway.apiKey);
      return {
        installed: true,
        authenticated,
        enabled: authenticated,
        statusMessage: authenticated ? null : "Anthropic gateway token is not configured"
      };
    }
    const authenticated = Boolean(gateway.apiKey);
    return {
      installed: true,
      authenticated,
      enabled: authenticated,
      statusMessage: authenticated ? null : "LLM gateway API key is not configured"
    };
  }
  return { installed: true, authenticated: true, enabled: true, statusMessage: null };
}

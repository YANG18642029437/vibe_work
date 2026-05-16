import { nanoid } from "nanoid";
import type { AgentDialogGatewayConfig } from "../config";
import { resolveAvailableModelOptions, resolveProvider } from "../providers/provider-registry";
import type { ProviderName, RunnerMode, RuntimeDefaults } from "../providers/provider-adapter";
import { DialogProcess } from "./dialog-process";
import { RuntimeStateStore } from "./runtime-state-store";
import { SessionMetadataStore, type SessionMetadataRecord } from "./session-metadata-store";

export interface CreateSessionInput {
  projectId: string;
  agentSessionId: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
  workspacePath: string;
  stateRoot: string;
  defaults: RuntimeDefaults;
  externalSessionId?: string | null;
  requestedSessionId?: string;
  restorePolicy?: "create" | "restore_or_create";
}

export interface SessionSupervisorOptions {
  gateway?: AgentDialogGatewayConfig;
  activeRunTimeoutMs?: number;
}

export class SessionSupervisor {
  private processes = new Map<string, DialogProcess>();

  constructor(private readonly options: SessionSupervisorOptions = {}) {}

  createSession(input: CreateSessionInput) {
    const agentDialogSessionId = input.requestedSessionId ?? `adlg_${nanoid(10)}`;
    const gatewaySummary = summarizeGateway(this.options.gateway);
    const availableModelOptions = resolveAvailableModelOptions(input.provider, input.runnerMode, {
      gateway: this.options.gateway
    });
    const availableModels = availableModelOptions.map((model) => model.id);
    const process = new DialogProcess(
      {
        agentDialogSessionId,
        projectId: input.projectId,
        agentSessionId: input.agentSessionId,
        provider: input.provider,
        runnerMode: input.runnerMode,
        workspacePath: input.workspacePath,
        stateRoot: input.stateRoot,
        availableModels,
        availableModelOptions,
        gateway: gatewaySummary
      },
      resolveProvider(input.provider, input.runnerMode, {
        gateway: this.options.gateway
      }),
      input.defaults,
      input.externalSessionId ?? null,
      1,
      {
        activeRunTimeoutMs: this.options.activeRunTimeoutMs ?? 0
      }
    );

    this.processes.set(agentDialogSessionId, process);
    upsertSessionMetadata(process.snapshot());
    return process.snapshot();
  }

  ensureSession(input: CreateSessionInput) {
    if (input.requestedSessionId && this.processes.has(input.requestedSessionId)) {
      return this.processes.get(input.requestedSessionId)!.snapshot();
    }
    if (input.restorePolicy === "restore_or_create") {
      const restored = this.restoreSession(input);
      if (restored) {
        return restored.snapshot();
      }
    }
    return this.createSession(input);
  }

  getSession(sessionId: string) {
    return this.requireProcess(sessionId).snapshot();
  }

  listSessionMetadata(input: { projectId?: string; includeArchived?: boolean; limit?: number }) {
    const byStateRoot = new Map<string, DialogProcess>();
    for (const process of this.processes.values()) {
      byStateRoot.set(process.view.stateRoot, process);
    }
    const limit = Math.max(1, Math.min(input.limit ?? 20, 100));
    const sessions = Array.from(byStateRoot.values())
      .flatMap((process) =>
        new SessionMetadataStore(process.view.stateRoot).listSessions({
          projectId: input.projectId,
          includeArchived: input.includeArchived,
          limit: 100
        }).sessions
      )
      .sort(compareSessionMetadata)
      .slice(0, limit);
    return { sessions };
  }

  getSessionMetadata(sessionId: string) {
    const store = this.findMetadataStore(sessionId);
    const metadata = store?.getSession(sessionId);
    if (!metadata) {
      throw new Error("SESSION_NOT_FOUND");
    }
    return metadata;
  }

  updateSessionMetadata(sessionId: string, input: { title?: string; starred?: boolean; archived?: boolean }) {
    const store = this.findMetadataStore(sessionId);
    const metadata = store?.updateSession(sessionId, input);
    if (!metadata) {
      throw new Error("SESSION_NOT_FOUND");
    }
    return metadata;
  }

  interruptSession(sessionId: string) {
    return this.requireProcess(sessionId).interruptActiveRun();
  }

  getQueueStatus(sessionId: string) {
    return this.requireProcess(sessionId).getQueueSnapshot();
  }

  cancelQueuedRun(sessionId: string, runId: string) {
    return this.requireProcess(sessionId).cancelQueuedRun(runId);
  }

  requireProcess(sessionId: string): DialogProcess {
    const process = this.processes.get(sessionId);
    if (!process) {
      throw new Error("SESSION_NOT_FOUND");
    }
    return process;
  }

  private restoreSession(input: CreateSessionInput): DialogProcess | null {
    const requestedSessionId = input.requestedSessionId;
    const stateStore = new RuntimeStateStore(input.stateRoot);
    const stored = stateStore.loadSession();
    if (!stored) {
      return null;
    }
    if (requestedSessionId && stored.agentDialogSessionId !== requestedSessionId) {
      return null;
    }
    if (!requestedSessionId && stored.projectId !== input.projectId) {
      return null;
    }
    const restoredExternalSessionId = stored.externalSessionId ?? input.externalSessionId ?? null;
    const fallbackModelOptions = resolveAvailableModelOptions(stored.provider as ProviderName, stored.runnerMode as RunnerMode, {
      gateway: this.options.gateway
    });
    const shouldRefreshModelCatalog = hasConfiguredModelsFor(
      this.options.gateway,
      stored.provider as ProviderName,
      stored.runnerMode as RunnerMode
    );
    const restoredAvailableModels =
      shouldRefreshModelCatalog
        ? fallbackModelOptions.map((model) => model.id)
        : Array.isArray(stored.availableModels) && stored.availableModels.length > 0
        ? stored.availableModels
        : fallbackModelOptions.map((model) => model.id);
    const restoredAvailableModelOptions =
      shouldRefreshModelCatalog
        ? fallbackModelOptions
        : Array.isArray(stored.availableModelOptions) && stored.availableModelOptions.length > 0
        ? stored.availableModelOptions
        : restoredAvailableModels.map((id) => {
            const configured = fallbackModelOptions.find((model) => model.id === id);
            return configured ?? {
              id,
              provider: stored.provider as ProviderName,
              runnerMode: stored.runnerMode as RunnerMode
            };
          });

    const process = new DialogProcess(
      {
        agentDialogSessionId: stored.agentDialogSessionId,
        projectId: stored.projectId,
        agentSessionId: stored.agentSessionId,
        provider: stored.provider,
        runnerMode: stored.runnerMode,
        workspacePath: stored.workspacePath,
        stateRoot: stored.stateRoot,
        availableModels: restoredAvailableModels,
        availableModelOptions: restoredAvailableModelOptions,
        gateway: stored.gateway && typeof stored.gateway === "object" ? stored.gateway : summarizeGateway(this.options.gateway)
      },
      resolveProvider(stored.provider as ProviderName, stored.runnerMode as RunnerMode, {
        gateway: this.options.gateway
      }),
      stored.defaults,
      restoredExternalSessionId,
      stored.modeVersion ?? 1,
      {
        activeRunTimeoutMs: this.options.activeRunTimeoutMs ?? 0
      }
    );
    this.processes.set(stored.agentDialogSessionId, process);
    upsertSessionMetadata(process.snapshot());
    return process;
  }

  private findMetadataStore(sessionId: string): SessionMetadataStore | null {
    const process = this.processes.get(sessionId);
    if (process) {
      return new SessionMetadataStore(process.view.stateRoot);
    }

    const stateRoots = new Set(Array.from(this.processes.values()).map((item) => item.view.stateRoot));
    for (const stateRoot of stateRoots) {
      const store = new SessionMetadataStore(stateRoot);
      if (store.getSession(sessionId)) {
        return store;
      }
    }
    return null;
  }
}

function summarizeGateway(gateway: AgentDialogGatewayConfig | undefined) {
  if (!gateway) {
    return {
      enabled: false,
      source: "none"
    };
  }
  return {
    enabled: gateway.enabled,
    source: gateway.enabled ? "cliproxy" : "disabled",
    ...(gateway.baseUrl ? { baseUrl: gateway.baseUrl } : {})
  };
}

function hasConfiguredModelsFor(
  gateway: AgentDialogGatewayConfig | undefined,
  provider: ProviderName,
  runnerMode: RunnerMode
) {
  return (
    gateway?.models.some((model) => {
      if (model.provider && model.provider !== provider) {
        return false;
      }
      if (model.runnerMode && model.runnerMode !== runnerMode) {
        return false;
      }
      return model.id.trim().length > 0;
    }) ?? false
  );
}

function upsertSessionMetadata(view: ReturnType<DialogProcess["snapshot"]>) {
  new SessionMetadataStore(view.stateRoot).upsertSession(toMetadataRecord(view));
}

function toMetadataRecord(view: ReturnType<DialogProcess["snapshot"]>): SessionMetadataRecord {
  const now = new Date().toISOString();
  return {
    agentSessionId: view.agentSessionId,
    agentDialogSessionId: view.agentDialogSessionId,
    externalSessionId: view.externalSessionId,
    provider: view.provider,
    runnerMode: view.runnerMode,
    title: `New session ${now.slice(0, 16).replace("T", " ")}`,
    titleSource: "fallback",
    starred: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
    summary: {
      messageCount: 0
    }
  };
}

function compareSessionMetadata(a: SessionMetadataRecord, b: SessionMetadataRecord): number {
  if (a.starred !== b.starred) {
    return a.starred ? -1 : 1;
  }
  if (a.archived !== b.archived) {
    return a.archived ? 1 : -1;
  }
  return Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt);
}

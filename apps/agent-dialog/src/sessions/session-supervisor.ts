import { nanoid } from "nanoid";
import { resolveProvider } from "../providers/provider-registry";
import type { ProviderName, RunnerMode, RuntimeDefaults } from "../providers/provider-adapter";
import { DialogProcess } from "./dialog-process";
import { RuntimeStateStore } from "./runtime-state-store";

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

export class SessionSupervisor {
  private processes = new Map<string, DialogProcess>();

  createSession(input: CreateSessionInput) {
    const agentDialogSessionId = input.requestedSessionId ?? `adlg_${nanoid(10)}`;
    const process = new DialogProcess(
      {
        agentDialogSessionId,
        projectId: input.projectId,
        agentSessionId: input.agentSessionId,
        provider: input.provider,
        runnerMode: input.runnerMode,
        workspacePath: input.workspacePath,
        stateRoot: input.stateRoot
      },
      resolveProvider(input.provider, input.runnerMode),
      input.defaults,
      input.externalSessionId ?? null
    );

    this.processes.set(agentDialogSessionId, process);
    return process.snapshot();
  }

  ensureSession(input: CreateSessionInput) {
    if (input.requestedSessionId && this.processes.has(input.requestedSessionId)) {
      return this.processes.get(input.requestedSessionId)!.snapshot();
    }
    if (input.restorePolicy === "restore_or_create" && input.requestedSessionId) {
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

  interruptSession(sessionId: string) {
    return this.requireProcess(sessionId).interruptActiveRun();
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
    if (!requestedSessionId) {
      return null;
    }
    const stateStore = new RuntimeStateStore(input.stateRoot);
    const stored = stateStore.loadSession();
    if (!stored || stored.agentDialogSessionId !== requestedSessionId) {
      return null;
    }

    const process = new DialogProcess(
      {
        agentDialogSessionId: stored.agentDialogSessionId,
        projectId: stored.projectId,
        agentSessionId: stored.agentSessionId,
        provider: stored.provider,
        runnerMode: stored.runnerMode,
        workspacePath: stored.workspacePath,
        stateRoot: stored.stateRoot
      },
      resolveProvider(stored.provider as ProviderName, stored.runnerMode as RunnerMode),
      stored.defaults,
      stored.externalSessionId ?? null,
      stored.modeVersion ?? 1
    );
    this.processes.set(stored.agentDialogSessionId, process);
    return process;
  }
}

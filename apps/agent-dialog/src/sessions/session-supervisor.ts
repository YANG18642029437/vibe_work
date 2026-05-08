import { nanoid } from "nanoid";
import { resolveProvider } from "../providers/provider-registry";
import type { ProviderName, RunnerMode, RuntimeDefaults } from "../providers/provider-adapter";
import { DialogProcess } from "./dialog-process";

export interface CreateSessionInput {
  projectId: string;
  agentSessionId: string;
  provider: ProviderName;
  runnerMode: RunnerMode;
  workspacePath: string;
  stateRoot: string;
  defaults: RuntimeDefaults;
  externalSessionId?: string | null;
}

export class SessionSupervisor {
  private processes = new Map<string, DialogProcess>();

  createSession(input: CreateSessionInput) {
    const agentDialogSessionId = `adlg_${nanoid(10)}`;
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
}

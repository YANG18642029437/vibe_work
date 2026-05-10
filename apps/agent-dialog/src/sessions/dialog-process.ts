import { nanoid } from "nanoid";
import { createEvent, type AgentEventEnvelope } from "../events/agent-event";
import type { PermissionMode, ProviderAdapter, RuntimeDefaults, RuntimeOverrides } from "../providers/provider-adapter";
import { EventBus } from "./event-bus";
import { MessageQueue } from "./message-queue";
import { ReplayBuffer } from "./replay-buffer";
import { RuntimeStateStore, type PendingApprovalRecord } from "./runtime-state-store";

export interface QueueMessageInput {
  messageId?: string;
  input: {
    text: string;
    attachments?: unknown[];
  };
  overrides?: RuntimeOverrides;
  client?: {
    browserClientId?: string;
  };
}

export interface DialogProcessView {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  stateRoot: string;
  processState: string;
  externalSessionId: string | null;
  defaults: RuntimeDefaults;
  modeVersion: number;
}

export class DialogProcess {
  readonly queue = new MessageQueue<QueueMessageInput & {
    runId: string;
    messageId: string;
    effective: RuntimeDefaults;
  }>();
  readonly replayBuffer = new ReplayBuffer();
  readonly eventBus = new EventBus();
  private processState = "idle";
  private externalSessionId: string | null;
  private readonly defaults: RuntimeDefaults;
  private modeVersion = 1;
  private readonly stateStore: RuntimeStateStore;
  private providerChain: Promise<void> = Promise.resolve();
  private activeRunAbortController: AbortController | null = null;
  private activeRunId: string | null = null;
  private interruptRequestedRunId: string | null = null;
  private pendingApprovals = new Map<string, PendingApprovalRecord>();

  constructor(
    readonly view: Omit<DialogProcessView, "processState" | "externalSessionId" | "defaults" | "modeVersion">,
    private readonly provider: ProviderAdapter,
    defaults: RuntimeDefaults,
    initialExternalSessionId: string | null = null
  ) {
    this.defaults = defaults;
    this.externalSessionId = initialExternalSessionId;
    this.stateStore = new RuntimeStateStore(this.view.stateRoot);
    this.stateStore.initialize(this.toSessionRecord());
    for (const pending of this.stateStore.loadPendingApprovals()) {
      this.pendingApprovals.set(pending.approvalId, pending);
    }
  }

  snapshot(): DialogProcessView {
    return {
      ...this.view,
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults,
      modeVersion: this.modeVersion
    };
  }

  appendEvent(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    const envelope = this.replayBuffer.append(event);
    this.syncPendingApprovals(envelope);
    this.stateStore.appendTranscriptEvent(envelope);
    this.eventBus.broadcast(envelope);
    return envelope;
  }

  loadTranscript(input: { afterSeq?: number; limit?: number }) {
    const transcript = this.stateStore.loadTranscript({
      ...input,
      sessionId: this.view.agentDialogSessionId
    });
    return {
      sessionId: this.view.agentDialogSessionId,
      ...transcript
    };
  }

  resolveApproval(
    approvalId: string,
    input: { decision: "approved" | "denied"; comment?: string; client?: { browserClientId?: string } }
  ) {
    const pending = this.pendingApprovals.get(approvalId);
    if (!pending) {
      throw new Error("APPROVAL_NOT_FOUND");
    }
    this.pendingApprovals.delete(approvalId);
    this.persistPendingApprovals();
    const runId = pending.runId;
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId,
        type: "approval.resolved",
        payload: {
          approvalId,
          decision: input.decision,
          comment: input.comment,
          browserClientId: input.client?.browserClientId
        }
      })
    );
    if (this.pendingApprovals.size === 0 && this.processState === "waiting_approval") {
      this.setProcessState("idle");
    }
    return {
      accepted: true,
      approvalId,
      decision: input.decision
    };
  }

  async queueMessage(input: QueueMessageInput) {
    const effective = applyOverrides(this.defaults, input.overrides);
    const queued = {
      ...input,
      messageId: input.messageId ?? `msg_${nanoid(10)}`,
      runId: `run_${nanoid(10)}`,
      effective
    };

    this.stateStore.appendHistoryInput({
      messageId: queued.messageId,
      runId: queued.runId,
      text: queued.input.text,
      attachments: queued.input.attachments ?? [],
      browserClientId: queued.client?.browserClientId,
      effective: queued.effective,
      queuedAt: new Date().toISOString()
    });
    const queuedLength = this.queue.push(queued);
    this.providerChain = this.providerChain.then(() => this.runProvider(queued));
    void this.providerChain;

    return {
      accepted: true,
      runId: queued.runId,
      queuedPosition: Math.max(0, queuedLength - 1),
      effective
    };
  }

  interruptActiveRun(): { interrupted: boolean; runId?: string; reason?: string } {
    if (!this.activeRunAbortController || !this.activeRunId) {
      return {
        interrupted: false,
        reason: "NO_ACTIVE_RUN"
      };
    }

    if (this.processState === "interrupting") {
      return {
        interrupted: true,
        runId: this.activeRunId
      };
    }

    this.interruptRequestedRunId = this.activeRunId;
    this.setProcessState("interrupting", this.activeRunId);
    this.appendEvent(
      createEvent({
        sessionId: this.view.agentDialogSessionId,
        runId: this.activeRunId,
        type: "status",
        payload: {
          processState: "interrupting"
        }
      })
    );
    this.activeRunAbortController.abort();
    return {
      interrupted: true,
      runId: this.activeRunId
    };
  }

  setPermissionMode(permissionMode: PermissionMode): { permissionMode: PermissionMode; modeVersion: number } {
    if (this.defaults.permissionMode !== permissionMode) {
      this.defaults.permissionMode = permissionMode;
      this.modeVersion += 1;
      this.stateStore.persistRuntimeDefaults(this.defaults);
      this.stateStore.persistSession(this.toSessionRecord());
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          type: "status",
          payload: {
            permissionMode: this.defaults.permissionMode,
            processState: this.processState
          }
        })
      );
    }
    return {
      permissionMode: this.defaults.permissionMode,
      modeVersion: this.modeVersion
    };
  }

  private async runProvider(input: QueueMessageInput & {
    runId: string;
    messageId: string;
    effective: RuntimeDefaults;
  }) {
    const abortController = new AbortController();
    this.activeRunAbortController = abortController;
    this.activeRunId = input.runId;
    this.setProcessState("running", input.runId);
    try {
      for await (const event of this.provider.run({
        messageId: input.messageId,
        runId: input.runId,
        text: input.input.text,
        sessionId: this.view.agentDialogSessionId,
        externalSessionId: this.externalSessionId,
        workspacePath: this.view.workspacePath,
        stateRoot: this.view.stateRoot,
        model: input.effective.model,
        permissionMode: input.effective.permissionMode,
        thinkingEnabled: input.effective.thinkingEnabled,
        attachments: input.input.attachments ?? [],
        browserClientId: input.client?.browserClientId,
        abortSignal: abortController.signal
      })) {
        this.captureExternalSessionId(event);
        this.appendEvent(event);
      }
      if (this.hasPendingApprovalForRun(input.runId)) {
        this.setProcessState("waiting_approval");
      } else {
        this.setProcessState("idle");
      }
    } catch (error) {
      if (this.interruptRequestedRunId === input.runId && isAbortError(error)) {
        this.appendEvent(
          createEvent({
            sessionId: this.view.agentDialogSessionId,
            runId: input.runId,
            type: "turn.completed",
            payload: {
              status: "interrupted",
              externalSessionId: this.externalSessionId
            }
          })
        );
        this.setProcessState("idle");
        return;
      }
      this.setProcessState("failed");
      this.appendEvent(
        createEvent({
          sessionId: this.view.agentDialogSessionId,
          runId: input.runId,
          type: "error",
          payload: {
            message: error instanceof Error ? error.message : "provider failed"
          }
        })
      );
    } finally {
      if (this.activeRunId === input.runId) {
        this.activeRunAbortController = null;
        this.activeRunId = null;
      }
      if (this.interruptRequestedRunId === input.runId) {
        this.interruptRequestedRunId = null;
      }
    }
  }

  recordBrowserLease(browserClientId: string, replacedPrevious: boolean): void {
    this.stateStore.persistBrowserLease({
      browserClientId,
      replacedPrevious
    });
  }

  private captureExternalSessionId(event: Omit<AgentEventEnvelope, "seq">) {
    const payload = event.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return;
    }

    const externalSessionId = (payload as Record<string, unknown>).externalSessionId;
    if (typeof externalSessionId === "string" && externalSessionId.length > 0) {
      this.externalSessionId = externalSessionId;
      this.stateStore.persistSession(this.toSessionRecord());
      this.stateStore.persistProcessState({
        processState: this.processState,
        externalSessionId: this.externalSessionId
      });
    }
  }

  private setProcessState(nextState: string, activeRunId?: string) {
    this.processState = nextState;
    this.stateStore.persistProcessState({
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      activeRunId
    });
  }

  private toSessionRecord() {
    return {
      agentDialogSessionId: this.view.agentDialogSessionId,
      projectId: this.view.projectId,
      agentSessionId: this.view.agentSessionId,
      provider: this.view.provider,
      runnerMode: this.view.runnerMode,
      workspacePath: this.view.workspacePath,
      stateRoot: this.view.stateRoot,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults
    };
  }

  private hasPendingApprovalForRun(runId: string): boolean {
    for (const pending of this.pendingApprovals.values()) {
      if (pending.runId === runId) {
        return true;
      }
    }
    return false;
  }

  private syncPendingApprovals(event: AgentEventEnvelope): void {
    if (event.type === "approval.requested") {
      const payload = toRecord(event.payload);
      const approvalId = stringOrUndefined(payload?.approvalId) ?? `approval-${event.seq}`;
      const pending: PendingApprovalRecord = {
        approvalId,
        runId: event.runId,
        title: stringOrUndefined(payload?.title) ?? "需要确认",
        body: stringOrUndefined(payload?.body),
        createdAt: event.timestamp
      };
      this.pendingApprovals.set(approvalId, pending);
      this.persistPendingApprovals();
      this.setProcessState("waiting_approval", event.runId);
      return;
    }
    if (event.type === "approval.resolved") {
      const payload = toRecord(event.payload);
      const approvalId = stringOrUndefined(payload?.approvalId);
      if (approvalId) {
        this.pendingApprovals.delete(approvalId);
        this.persistPendingApprovals();
      }
    }
  }

  private persistPendingApprovals() {
    this.stateStore.persistPendingApprovals(Array.from(this.pendingApprovals.values()));
  }
}

function isAbortError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return message === "aborted" || message.includes("abort");
}

function applyOverrides(defaults: RuntimeDefaults, overrides?: RuntimeOverrides): RuntimeDefaults {
  if (!overrides) {
    return defaults;
  }
  return {
    model: overrides.model ?? defaults.model,
    permissionMode: overrides.permissionMode ?? defaults.permissionMode,
    thinkingEnabled: overrides.thinkingEnabled ?? defaults.thinkingEnabled
  };
}

function toRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

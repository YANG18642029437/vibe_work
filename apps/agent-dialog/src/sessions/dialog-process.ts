import { nanoid } from "nanoid";
import { createEvent, type AgentEventEnvelope } from "../events/agent-event";
import type { ProviderAdapter, RuntimeDefaults, RuntimeOverrides } from "../providers/provider-adapter";
import { EventBus } from "./event-bus";
import { MessageQueue } from "./message-queue";
import { ReplayBuffer } from "./replay-buffer";
import { RuntimeStateStore } from "./runtime-state-store";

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
  private readonly stateStore: RuntimeStateStore;
  private providerChain: Promise<void> = Promise.resolve();

  constructor(
    readonly view: Omit<DialogProcessView, "processState" | "externalSessionId" | "defaults">,
    private readonly provider: ProviderAdapter,
    defaults: RuntimeDefaults,
    initialExternalSessionId: string | null = null
  ) {
    this.defaults = defaults;
    this.externalSessionId = initialExternalSessionId;
    this.stateStore = new RuntimeStateStore(this.view.stateRoot);
    this.stateStore.initialize(this.toSessionRecord());
  }

  snapshot(): DialogProcessView {
    return {
      ...this.view,
      processState: this.processState,
      externalSessionId: this.externalSessionId,
      defaults: this.defaults
    };
  }

  appendEvent(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    const envelope = this.replayBuffer.append(event);
    this.eventBus.broadcast(envelope);
    return envelope;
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

  private async runProvider(input: QueueMessageInput & {
    runId: string;
    messageId: string;
    effective: RuntimeDefaults;
  }) {
    this.setProcessState("in_turn", input.runId);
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
        browserClientId: input.client?.browserClientId
      })) {
        this.captureExternalSessionId(event);
        this.appendEvent(event);
      }
      this.setProcessState("idle");
    } catch (error) {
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

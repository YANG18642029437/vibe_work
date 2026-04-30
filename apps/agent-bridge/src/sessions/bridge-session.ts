import type { AgentBridgeConfig, BridgeProviderName, BridgeRunnerMode } from "../config.js";
import type { BridgeEvent, BridgeSessionStatus } from "../events/bridge-event.js";
import { nowIso } from "../events/bridge-event.js";
import type { AgentProvider, ProviderSession, UserPrompt } from "../providers/types.js";
import { MessageQueue } from "./message-queue.js";
import { ReplayBuffer, type ReplayEntry } from "./replay-buffer.js";

export interface BridgeSessionCreateOptions {
  id: string;
  provider: AgentProvider;
  providerName: BridgeProviderName;
  runnerMode: BridgeRunnerMode;
  workspacePath: string;
  config: AgentBridgeConfig;
  externalSessionId?: string;
  replayMaxEvents?: number;
}

export class BridgeSession {
  readonly id: string;
  readonly providerName: BridgeProviderName;
  readonly runnerMode: BridgeRunnerMode;
  readonly workspacePath: string;
  private readonly replay: ReplayBuffer<BridgeEvent>;
  private readonly subscribers = new Set<MessageQueue<ReplayEntry<BridgeEvent>>>();
  private providerSession: ProviderSession;
  private pumpDone: Promise<void>;
  private currentStatus: BridgeSessionStatus = "ready";
  private closed = false;

  private constructor(options: BridgeSessionCreateOptions, providerSession: ProviderSession) {
    this.id = options.id;
    this.providerName = options.providerName;
    this.runnerMode = options.runnerMode;
    this.workspacePath = options.workspacePath;
    this.providerSession = providerSession;
    this.replay = new ReplayBuffer<BridgeEvent>({ maxEvents: options.replayMaxEvents ?? 500 });
    this.publish({
      type: "session_started",
      sessionId: this.id,
      provider: this.providerName,
      runnerMode: this.runnerMode,
      externalSessionId: providerSession.externalSessionId ?? options.externalSessionId,
      timestamp: nowIso()
    });
    this.pumpDone = this.pumpProviderEvents();
  }

  static async create(options: BridgeSessionCreateOptions): Promise<BridgeSession> {
    const providerSession = await options.provider.start({
      sessionId: options.id,
      workspacePath: options.workspacePath,
      provider: options.providerName,
      runnerMode: options.runnerMode,
      externalSessionId: options.externalSessionId,
      config: options.config
    });
    return new BridgeSession(options, providerSession);
  }

  get status(): BridgeSessionStatus {
    return this.currentStatus;
  }

  async sendMessage(message: UserPrompt): Promise<string> {
    this.ensureOpen();
    const runId = `run-${message.messageId}`;
    this.currentStatus = "running";
    this.publish({
      type: "user_message",
      sessionId: this.id,
      runId,
      messageId: message.messageId,
      text: message.text,
      timestamp: message.timestamp ?? nowIso()
    });
    await this.providerSession.send(message);
    return runId;
  }

  async interrupt(): Promise<void> {
    this.ensureOpen();
    await this.providerSession.interrupt();
  }

  subscribe(afterSeq = 0): AsyncIterable<BridgeEvent> {
    const envelopes = this.subscribeEnvelopes(afterSeq);
    return {
      async *[Symbol.asyncIterator]() {
        for await (const envelope of envelopes) {
          yield envelope.event;
        }
      }
    };
  }

  subscribeEnvelopes(afterSeq = 0): AsyncIterable<ReplayEntry<BridgeEvent>> {
    const queue = new MessageQueue<ReplayEntry<BridgeEvent>>();
    const connected: BridgeEvent = {
      type: "connected",
      sessionId: this.id,
      status: this.currentStatus,
      timestamp: nowIso()
    };

    queue.push({ seq: 0, id: "connected", event: connected });
    for (const entry of this.replay.after(afterSeq)) {
      queue.push(entry);
    }
    this.subscribers.add(queue);

    return this.withCleanup(queue);
  }

  snapshot(): Array<ReplayEntry<BridgeEvent>> {
    return this.replay.snapshot();
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.providerSession.close();
    for (const subscriber of this.subscribers) {
      subscriber.close();
    }
    this.subscribers.clear();
    await this.pumpDone.catch(() => undefined);
  }

  private async pumpProviderEvents(): Promise<void> {
    try {
      for await (const event of this.providerSession.events) {
        const normalized = this.normalizeSessionId(event);
        if (normalized.type === "status") {
          this.currentStatus = normalized.status;
        } else if (normalized.type === "complete") {
          this.currentStatus = "ready";
        } else if (normalized.type === "error") {
          this.currentStatus = "failed";
        }
        this.publish(normalized);
      }
    } catch (error) {
      if (!this.closed) {
        this.currentStatus = "failed";
        this.publish({
          type: "error",
          sessionId: this.id,
          message: error instanceof Error ? error.message : String(error),
          timestamp: nowIso()
        });
      }
    }
  }

  private normalizeSessionId(event: BridgeEvent): BridgeEvent {
    if (event.type === "heartbeat") {
      return event;
    }
    return { ...event, sessionId: this.id } as BridgeEvent;
  }

  private publish(event: BridgeEvent): void {
    const entry = this.replay.push(event);
    for (const subscriber of this.subscribers) {
      subscriber.push(entry);
    }
  }

  private withCleanup(queue: MessageQueue<ReplayEntry<BridgeEvent>>): AsyncIterable<ReplayEntry<BridgeEvent>> {
    const self = this;
    return {
      async *[Symbol.asyncIterator]() {
        try {
          yield* queue.generator();
        } finally {
          self.subscribers.delete(queue);
          queue.close();
        }
      }
    };
  }

  private ensureOpen(): void {
    if (this.closed) {
      throw new Error(`bridge session ${this.id} is closed`);
    }
  }
}

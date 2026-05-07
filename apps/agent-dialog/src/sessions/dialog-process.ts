import { nanoid } from "nanoid";
import { createEvent, type AgentEventEnvelope } from "../events/agent-event";
import type { ProviderAdapter } from "../providers/provider-adapter";
import { EventBus } from "./event-bus";
import { MessageQueue } from "./message-queue";
import { ReplayBuffer } from "./replay-buffer";

export interface QueueMessageInput {
  messageId?: string;
  text: string;
}

export interface DialogProcessView {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  processState: string;
  externalSessionId: string | null;
}

export class DialogProcess {
  readonly queue = new MessageQueue<QueueMessageInput & { runId: string; messageId: string }>();
  readonly replayBuffer = new ReplayBuffer();
  readonly eventBus = new EventBus();
  private processState = "idle";

  constructor(
    readonly view: Omit<DialogProcessView, "processState" | "externalSessionId">,
    private readonly provider: ProviderAdapter
  ) {}

  snapshot(): DialogProcessView {
    return {
      ...this.view,
      processState: this.processState,
      externalSessionId: null
    };
  }

  appendEvent(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    const envelope = this.replayBuffer.append(event);
    this.eventBus.broadcast(envelope);
    return envelope;
  }

  async queueMessage(input: QueueMessageInput) {
    const queued = {
      messageId: input.messageId ?? `msg_${nanoid(10)}`,
      runId: `run_${nanoid(10)}`,
      text: input.text
    };

    this.queue.push(queued);
    void this.runProvider(queued);

    return {
      accepted: true,
      runId: queued.runId,
      queuedAs: "current" as const
    };
  }

  private async runProvider(input: QueueMessageInput & { runId: string; messageId: string }) {
    this.processState = "in_turn";
    try {
      for await (const event of this.provider.run({
        messageId: input.messageId,
        runId: input.runId,
        text: input.text,
        sessionId: this.view.agentDialogSessionId,
        workspacePath: this.view.workspacePath
      })) {
        this.appendEvent(event);
      }
      this.processState = "idle";
    } catch (error) {
      this.processState = "failed";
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
}

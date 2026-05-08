import { nanoid } from "nanoid";
import { createEvent, type AgentEventEnvelope } from "../events/agent-event";
import type { DialogProcess } from "./dialog-process";
import type { Subscriber } from "./event-bus";

export interface SubscriptionOptions {
  browserClientId: string;
  lastEventId?: number;
  write(event: AgentEventEnvelope): void;
  close(): void;
}

export function subscribeToProcess(process: DialogProcess, options: SubscriptionOptions): () => void {
  const subscriber: Subscriber = {
    id: `sub_${nanoid(10)}`,
    browserClientId: options.browserClientId,
    send: options.write,
    close: options.close
  };

  const previous = process.eventBus.replaceSubscriber(subscriber);
  const replacedPrevious = previous?.browserClientId !== undefined && previous.browserClientId !== options.browserClientId;
  process.recordBrowserLease(options.browserClientId, replacedPrevious);
  if (previous) {
    if (previous.browserClientId !== options.browserClientId) {
      previous.send(
        process.replayBuffer.transient(
          createEvent({
            sessionId: process.view.agentDialogSessionId,
            type: "browser.takeover",
            payload: {
              browserClientId: options.browserClientId
            }
          })
        )
      );
    }
    previous.close();
  }

  const snapshot = process.snapshot();
  options.write(
    process.replayBuffer.transient(
      createEvent({
        sessionId: process.view.agentDialogSessionId,
        type: "connected",
        payload: {
          snapshot,
          latestSeq: process.replayBuffer.latestSeq()
        }
      })
    )
  );

  for (const event of process.replayBuffer.replayAfter(options.lastEventId)) {
    if (event.type !== "connected") {
      options.write(event);
    }
  }

  return () => {
    process.eventBus.removeSubscriber(subscriber.id);
  };
}

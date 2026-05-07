import type { AgentEventEnvelope } from "../events/agent-event";

export interface Subscriber {
  id: string;
  browserClientId: string;
  send(event: AgentEventEnvelope): void;
  close(): void;
}

export class EventBus {
  private subscriber?: Subscriber;

  replaceSubscriber(next: Subscriber): Subscriber | undefined {
    const previous = this.subscriber;
    this.subscriber = next;
    return previous && previous.id !== next.id ? previous : undefined;
  }

  removeSubscriber(id: string): void {
    if (this.subscriber?.id === id) {
      this.subscriber = undefined;
    }
  }

  currentSubscriber(): Subscriber | undefined {
    return this.subscriber;
  }

  broadcast(event: AgentEventEnvelope): void {
    this.subscriber?.send(event);
  }
}

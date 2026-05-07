import type { AgentEventEnvelope } from "../events/agent-event";

export class ReplayBuffer {
  private events: AgentEventEnvelope[] = [];
  private nextSeq = 1;

  constructor(private readonly capacity = 200) {}

  append(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    const envelope: AgentEventEnvelope = {
      ...event,
      seq: this.nextSeq++
    };

    this.events.push(envelope);
    if (this.events.length > this.capacity) {
      this.events.shift();
    }

    return envelope;
  }

  transient(event: Omit<AgentEventEnvelope, "seq">): AgentEventEnvelope {
    return {
      ...event,
      seq: this.nextSeq++
    };
  }

  replayAfter(seq?: number): AgentEventEnvelope[] {
    if (seq === undefined) {
      return [...this.events];
    }
    return this.events.filter((event) => event.seq > seq);
  }

  latestSeq(): number {
    return this.nextSeq - 1;
  }

  minSeq(): number | undefined {
    return this.events[0]?.seq;
  }
}

export interface ReplayBufferOptions {
  maxEvents: number;
}

export interface ReplayEntry<TEvent> {
  seq: number;
  id: string;
  event: TEvent;
}

export class ReplayBuffer<TEvent> {
  private readonly maxEvents: number;
  private entries: Array<ReplayEntry<TEvent>> = [];
  private nextSeq = 1;

  constructor(options: ReplayBufferOptions) {
    if (!Number.isInteger(options.maxEvents) || options.maxEvents <= 0) {
      throw new Error("maxEvents must be a positive integer");
    }
    this.maxEvents = options.maxEvents;
  }

  push(event: TEvent): ReplayEntry<TEvent> {
    const seq = this.nextSeq++;
    const entry: ReplayEntry<TEvent> = { seq, id: String(seq), event };
    this.entries.push(entry);
    if (this.entries.length > this.maxEvents) {
      this.entries = this.entries.slice(this.entries.length - this.maxEvents);
    }
    return entry;
  }

  after(seq: number): Array<ReplayEntry<TEvent>> {
    return this.entries.filter((entry) => entry.seq > seq);
  }

  snapshot(): Array<ReplayEntry<TEvent>> {
    return [...this.entries];
  }
}

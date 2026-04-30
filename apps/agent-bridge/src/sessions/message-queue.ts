export class MessageQueue<TMessage> {
  private readonly messages: TMessage[] = [];
  private readonly waiters: Array<(value: IteratorResult<TMessage>) => void> = [];
  private closed = false;

  push(message: TMessage): void {
    if (this.closed) {
      throw new Error("message queue is closed");
    }
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter({ done: false, value: message });
      return;
    }
    this.messages.push(message);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    while (this.waiters.length > 0) {
      const waiter = this.waiters.shift();
      waiter?.({ done: true, value: undefined });
    }
  }

  async *generator(): AsyncGenerator<TMessage> {
    while (true) {
      const next = this.shiftOrWait();
      const result = await next;
      if (result.done) {
        return;
      }
      yield result.value;
    }
  }

  private shiftOrWait(): Promise<IteratorResult<TMessage>> {
    const message = this.messages.shift();
    if (message !== undefined) {
      return Promise.resolve({ done: false, value: message });
    }
    if (this.closed) {
      return Promise.resolve({ done: true, value: undefined });
    }
    return new Promise((resolve) => this.waiters.push(resolve));
  }
}

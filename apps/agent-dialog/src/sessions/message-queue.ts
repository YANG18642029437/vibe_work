type Resolver<T> = (value: IteratorResult<T>) => void;

export class MessageQueue<T> {
  private items: T[] = [];
  private waiters: Resolver<T>[] = [];
  private closed = false;

  push(item: T): number {
    if (this.closed) {
      throw new Error("QUEUE_CLOSED");
    }

    const waiter = this.waiters.shift();
    if (waiter) {
      waiter({ value: item, done: false });
      return this.items.length;
    }

    this.items.push(item);
    return this.items.length;
  }

  async *generator(): AsyncGenerator<T> {
    while (true) {
      if (this.items.length > 0) {
        yield this.items.shift() as T;
        continue;
      }

      if (this.closed) {
        return;
      }

      const next = await new Promise<IteratorResult<T>>((resolve) => {
        this.waiters.push(resolve);
      });

      if (next.done) {
        return;
      }

      yield next.value;
    }
  }

  close(_reason?: string): void {
    this.closed = true;
    const waiters = this.waiters.splice(0);
    for (const waiter of waiters) {
      waiter({ value: undefined, done: true });
    }
  }
}

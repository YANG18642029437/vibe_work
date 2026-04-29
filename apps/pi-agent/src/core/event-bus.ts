export class EventBus<TEvent> {
  private readonly events: TEvent[] = [];

  emit(event: TEvent): void {
    this.events.push(event);
  }

  drain(): TEvent[] {
    return [...this.events];
  }
}

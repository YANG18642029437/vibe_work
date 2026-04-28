import type { SandboxRecord } from "./types.js";

export class SandboxStore {
  private readonly sandboxes = new Map<string, SandboxRecord>();

  public save(record: SandboxRecord): void {
    this.sandboxes.set(record.sandboxId, record);
  }

  public get(sandboxId: string): SandboxRecord | undefined {
    return this.sandboxes.get(sandboxId);
  }

  public list(): SandboxRecord[] {
    return Array.from(this.sandboxes.values());
  }

  public remove(sandboxId: string): void {
    this.sandboxes.delete(sandboxId);
  }
}

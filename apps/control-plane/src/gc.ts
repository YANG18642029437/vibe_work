import type { SandboxStore } from "./sandbox-store.js";
import type { SandboxRecord } from "./types.js";

export interface SandboxDeleteManager {
  deleteSandbox(record: SandboxRecord): Promise<void>;
}

export interface SandboxGcResult {
  scanned: number;
  expired: number;
  deleted: number;
  failed: number;
}

export interface SandboxGcLogger {
  info(payload: unknown, message?: string): void;
  error(payload: unknown, message?: string): void;
}

export const isSandboxExpired = (record: SandboxRecord, now: Date): boolean => {
  const createdAtMs = Date.parse(record.createdAt);
  if (Number.isNaN(createdAtMs)) {
    return false;
  }
  return createdAtMs + record.ttlSeconds * 1000 <= now.getTime();
};

export const runSandboxGarbageCollection = async (options: {
  store: SandboxStore;
  sandboxManager: SandboxDeleteManager;
  now?: () => Date;
  logger?: SandboxGcLogger;
}): Promise<SandboxGcResult> => {
  const now = options.now?.() ?? new Date();
  const records = options.store.list();
  const result: SandboxGcResult = {
    scanned: records.length,
    expired: 0,
    deleted: 0,
    failed: 0
  };

  for (const record of records) {
    if (!isSandboxExpired(record, now)) {
      continue;
    }

    result.expired += 1;

    try {
      await options.sandboxManager.deleteSandbox(record);
      options.store.remove(record.sandboxId);
      result.deleted += 1;
    } catch (error) {
      result.failed += 1;
      options.logger?.error({ error, sandboxId: record.sandboxId }, "sandbox ttl gc delete failed");
    }
  }

  return result;
};

export class SandboxGarbageCollector {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  public constructor(
    private readonly options: {
      intervalMs: number;
      store: SandboxStore;
      sandboxManager: SandboxDeleteManager;
      logger?: SandboxGcLogger;
    }
  ) {}

  public start(): void {
    if (this.options.intervalMs <= 0 || this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.options.intervalMs);
  }

  public stop(): void {
    if (!this.timer) {
      return;
    }

    clearInterval(this.timer);
    this.timer = undefined;
  }

  public async runOnce(): Promise<SandboxGcResult | undefined> {
    if (this.running) {
      return undefined;
    }

    this.running = true;
    try {
      const result = await runSandboxGarbageCollection(this.options);
      if (result.expired > 0 || result.failed > 0) {
        this.options.logger?.info(result, "sandbox ttl gc completed");
      }
      return result;
    } finally {
      this.running = false;
    }
  }
}

export type RuntimeConfigSyncStatus = "synced" | "unsynced" | "failed" | "disabled";

export type RuntimeConfigRestorePolicy = "sandbox_local" | "inject_on_sandbox_create" | "disabled";

export interface RuntimeConfigRecord {
  configId?: string;
  configType: string;
  configData: Record<string, unknown> & { configKey: string };
  restorePolicy: RuntimeConfigRestorePolicy;
  sync: {
    status: RuntimeConfigSyncStatus;
    lastSyncedAt?: string;
    lastSyncError?: string;
  };
  updatedAt?: string;
}

export interface RuntimeConfigIndex {
  schemaVersion: 1;
  configs: RuntimeConfigRecord[];
}

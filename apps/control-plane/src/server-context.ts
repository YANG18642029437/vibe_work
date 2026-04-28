import { AppError } from "./errors.js";
import type { AppConfig } from "./config.js";
import type { ProjectTaskStore } from "./project-task-store.js";
import type { RuntimeRequestOptions } from "./runtime-client.js";
import type { SandboxStore } from "./sandbox-store.js";
import type { TaskConversationStore } from "./task-conversation-store.js";
import type { SandboxRecord, SandboxStatus } from "./types.js";
import type { DeploymentHistory } from "./deployments.js";

export interface SandboxManager {
  createSandbox(image?: string, ttlSeconds?: number): Promise<SandboxRecord>;
  readSandboxStatus(record: SandboxRecord): Promise<SandboxStatus>;
  callRuntime<T>(record: SandboxRecord, path: string, options: RuntimeRequestOptions): Promise<T>;
  deleteSandbox(record: SandboxRecord): Promise<void>;
}

export interface ServerDependencies {
  sandboxStore?: SandboxStore;
  projectTaskStore?: ProjectTaskStore;
  sandboxManager?: SandboxManager;
  taskConversationStore?: TaskConversationStore;
}

export interface ServerContext {
  config: AppConfig;
  sandboxStore: SandboxStore;
  projectTaskStore: ProjectTaskStore;
  sandboxManager: SandboxManager;
  deploymentHistory: DeploymentHistory;
  taskConversationStore: TaskConversationStore;
  resolveSandboxRecord: (sandboxId: string) => SandboxRecord;
}

export const createResolveSandboxRecord = (sandboxStore: SandboxStore) => (sandboxId: string): SandboxRecord => {
  const record = sandboxStore.get(sandboxId);
  if (!record) {
    throw new AppError("SANDBOX_NOT_FOUND", `sandbox ${sandboxId} does not exist`, 404);
  }
  return record;
};

import { randomUUID } from "node:crypto";
import { ensure } from "./errors.js";
import type { TaskRecord, TaskStatus, VerificationStatus } from "./types.js";

export interface DeploymentRecord {
  deploymentId: string;
  taskId: string;
  sandboxId: string;
  target: "k8s-sandbox";
  status: "ready" | "failed";
  message: string;
  logs: string[];
  previewPath: string;
  taskSnapshot: {
    taskStatus: TaskStatus;
    verificationStatus: VerificationStatus;
    planPath: string | null;
    summaryPath: string | null;
    commitHash: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export type DeploymentHistory = Map<string, DeploymentRecord[]>;

const deployTargets = new Set<DeploymentRecord["target"]>(["k8s-sandbox"]);

export const maxDeploymentHistoryLimit = 50;

export const parseDeployTarget = (value: unknown): DeploymentRecord["target"] => {
  ensure(value === undefined || typeof value === "string", "INVALID_REQUEST", "target must be a string", 400);
  if (value === undefined) {
    return "k8s-sandbox";
  }
  ensure(deployTargets.has(value as DeploymentRecord["target"]), "INVALID_REQUEST", "target must be k8s-sandbox", 400);
  return value as DeploymentRecord["target"];
};

export const createDeploymentRecord = (task: TaskRecord, sandboxId: string, target: DeploymentRecord["target"]): DeploymentRecord => {
  const now = new Date().toISOString();
  return {
    deploymentId: `deploy_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    taskId: task.taskId,
    sandboxId,
    target,
    status: "ready",
    message: "deployment placeholder completed",
    logs: ["validate sandbox binding", "snapshot workspace metadata", "publish placeholder release"],
    previewPath: "index.html",
    taskSnapshot: {
      taskStatus: task.status,
      verificationStatus: task.verificationStatus,
      planPath: task.planPath,
      summaryPath: task.summaryPath,
      commitHash: task.commitHash
    },
    createdAt: now,
    updatedAt: now
  };
};

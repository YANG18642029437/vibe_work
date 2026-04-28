export interface SandboxRecord {
  sandboxId: string;
  podName: string;
  serviceName: string;
  namespace: string;
  image: string;
  createdAt: string;
  ttlSeconds: number;
}

export interface SandboxStatus {
  sandboxId: string;
  podName: string;
  serviceName: string;
  namespace: string;
  phase: string;
  podIP: string | null;
  nodePort: number | null;
  nodeName: string | null;
  createdAt: string;
  image: string;
  ttlSeconds: number;
}

export type ProjectType = "web_app" | "mobile_app" | "mini_app" | "agent" | "workflow" | "skill";

export type TaskStatus = "pending" | "running" | "succeeded" | "failed";

export type VerificationStatus = "not_run" | "passed" | "failed";

export interface ProjectRecord {
  projectId: string;
  name: string;
  type: ProjectType;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  taskId: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  prompt: string;
  planPath: string | null;
  summaryPath: string | null;
  sandboxId: string | null;
  verificationStatus: VerificationStatus;
  commitHash: string | null;
  createdAt: string;
  updatedAt: string;
}

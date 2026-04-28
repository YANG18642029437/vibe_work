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

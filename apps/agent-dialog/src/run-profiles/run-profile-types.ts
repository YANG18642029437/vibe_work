export type RunProfileType = "frontend" | "backend" | "docs" | "worker" | "database" | "custom";
export type RunProfileStatus = "idle" | "starting" | "running" | "stopped" | "failed";
export type RunProfileRunMode = "manual" | "long_running";

export interface RunProfileRuntimeRequirements {
  node?: string | null;
  packageManager?: "pnpm" | "npm" | "yarn" | "bun" | string | null;
  java?: string | null;
  python?: string | null;
  go?: string | null;
  systemPackages?: string[];
  detectCommand?: string | null;
}

export interface RunProfileEnvVar {
  name: string;
  value?: string | null;
  secret?: boolean;
  source?: "ai_detected" | "user" | "runtime_config" | "integration" | string;
  required?: boolean;
}

export interface RunProfilePort {
  containerPort: number;
  protocol: "http" | "https" | "tcp" | string;
  preview?: boolean;
  path?: string;
}

export interface RunProfileHealthCheck {
  type: "http" | "tcp" | "command" | string;
  url?: string;
  command?: string;
  expectedStatus?: number;
  intervalSeconds?: number;
  failureThreshold?: number;
}

export interface RunProfile {
  profileId: string;
  name: string;
  type: RunProfileType;
  cwd: string;
  description?: string;
  primaryPreview?: boolean;
  runtimeRequirements?: RunProfileRuntimeRequirements;
  installCommand?: string;
  buildCommand?: string;
  startCommand: string;
  stopCommand?: string;
  preRestartCommand?: string;
  envFilePaths?: string[];
  env?: RunProfileEnvVar[];
  ports: RunProfilePort[];
  healthCheck: RunProfileHealthCheck;
  dependencies?: string[];
  runMode: RunProfileRunMode;
  autoRestart?: boolean;
  watchChanges?: boolean;
  watchScopes?: string[];
  watchDebounceSeconds?: number;
  changeRedeployPolicy?: "auto_redeploy" | "ask_validate" | "ignore" | string;
  maxRestartAttempts?: number;
  failureAction?: "ask_ai_repair" | "stop" | "ask_user" | string;
  aiRepairPolicy?: "profile_only" | "config_only" | "code_and_config" | "ask_each_change" | string;
  logRetentionLines?: number;
}

export interface RunProfileIndex {
  schemaVersion: 1;
  generatedBy: "vibe-work-workspace-preview" | string;
  updatedAt: string;
  profiles: RunProfile[];
}

export interface RunProfileRuntimeStateRecord {
  profileId: string;
  status: RunProfileStatus;
  pid?: number;
  startedAt?: string;
  stoppedAt?: string;
  updatedAt: string;
  exitCode?: number | null;
  signal?: NodeJS.Signals | string | null;
  url?: string | null;
  error?: string | null;
  logs: string[];
}

export interface RunProfileRuntimeState {
  schemaVersion: 1;
  updatedAt: string;
  profiles: Record<string, RunProfileRuntimeStateRecord>;
}

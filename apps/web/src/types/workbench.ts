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

export interface CreateProjectInput {
  name: string;
  type: ProjectType;
  prompt: string;
}

export interface CreateProjectResult {
  project: ProjectRecord;
  task: TaskRecord;
}

export interface RunCommandResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
    created: boolean;
  };
  execution: {
    command: string;
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    truncated: boolean;
  };
}

export interface AiPlanningPayload {
  mode: "rule-based" | "remote-llm";
  prompt: string;
  strategy: "html_scaffold" | "ts_scaffold" | "readme_seed" | string;
  steps: string[];
  command: string;
}

export interface AiPlanResult {
  task: TaskRecord;
  planning: AiPlanningPayload;
}

export interface AiRunResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
    created: boolean;
  };
  planning: AiPlanningPayload;
  execution: {
    command: string;
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    truncated: boolean;
  };
}

export interface ProjectAiChatResult {
  project: ProjectRecord;
  task: TaskRecord;
  tasks: TaskRecord[];
  mode: "plan" | "run";
  planning: AiPlanningPayload;
  sandbox?: {
    sandboxId: string;
    created: boolean;
  };
  execution?: {
    command: string;
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    truncated: boolean;
  };
}

export interface TaskLogsResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
  };
  logs: unknown;
}

export interface TaskConversationMessage {
  id?: number | null;
  messageId: string;
  taskId: string;
  role: "user" | "assistant" | "system";
  kind:
    | "prompt"
    | "plan"
    | "command"
    | "result"
    | "assistant_thought"
    | "file_read_event"
    | "planning_result"
    | "code_reference"
    | "command_suggestion"
    | "runtime_command"
    | "runtime_output"
    | "test_result"
    | "deployment_event";
  content: string;
  createdAt: string;
}

export type ConversationEventType =
  | "user_message"
  | "assistant_thought"
  | "file_read_event"
  | "planning_result"
  | "code_reference"
  | "command_suggestion"
  | "runtime_command"
  | "runtime_output"
  | "test_result"
  | "deployment_event";

export interface ConversationEvent {
  id: string;
  taskId: string;
  type: ConversationEventType;
  title: string;
  description: string;
  content: string;
  createdAt: string;
  role: TaskConversationMessage["role"];
  rawKind: TaskConversationMessage["kind"];
  metadata?: Record<string, string>;
}

export type RuntimePanelTab = "preview" | "deploy" | "output" | "logs";

export interface TaskConversationResult {
  task: TaskRecord;
  messages: TaskConversationMessage[];
}

export interface TaskConversationStreamResult {
  task: TaskRecord;
  messages: TaskConversationMessage[];
  cursor: number;
}

export interface WorkspaceFileItem {
  name: string;
  isDir: boolean;
  size: number;
  modTime: string;
}

export interface TaskFilesResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
  };
  files: {
    path: string;
    items: WorkspaceFileItem[];
  };
}

export interface TaskFileContentResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
  };
  file: {
    path: string;
    content: string;
  };
}

export interface TaskFileWriteResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
  };
  file: {
    path: string;
    written: boolean;
  };
}

export interface TaskPreviewResult {
  task: TaskRecord;
  sandbox: {
    sandboxId: string;
  };
  preview: {
    status: "ready" | "missing";
    entryPath: string;
    contentType: "text/html";
    html: string;
  };
}

export interface TaskDeploymentRecord {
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

export interface TaskDeploymentResult {
  task: TaskRecord;
  deployment: TaskDeploymentRecord;
}

export interface TaskDeploymentDetailResult {
  task: TaskRecord;
  deployment: TaskDeploymentRecord;
}

export interface TaskDeploymentHistoryResult {
  task: TaskRecord;
  deployments: TaskDeploymentRecord[];
}

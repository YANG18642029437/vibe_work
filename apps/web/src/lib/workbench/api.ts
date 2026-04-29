import type {
  AiPlanResult,
  AiRunResult,
  CreateProjectInput,
  CreateProjectResult,
  ProjectAiChatResult,
  ProjectRecord,
  RunCommandResult,
  TaskConversationResult,
  TaskConversationStreamResult,
  TaskDeploymentDetailResult,
  TaskDeploymentHistoryResult,
  TaskDeploymentResult,
  TaskFileContentResult,
  TaskFileWriteResult,
  TaskFilesResult,
  TaskLogsResult,
  TaskPreviewResult,
  TaskRecord
} from "@/types/workbench";

const apiBase = import.meta.env.VITE_CONTROL_PLANE_BASE_URL ?? "/api";

const apiUrl = (path: string): string => `${apiBase.replace(/\/$/, "")}${path}`;

const requestJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers
    }
  });

  const payload = (await response.json()) as T & { code?: string; message?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? payload.code ?? `request failed: ${response.status}`);
  }

  return payload;
};

export const listProjects = async (): Promise<ProjectRecord[]> => {
  const payload = await requestJson<{ projects: ProjectRecord[] }>("/projects");
  return payload.projects;
};

export const listProjectTasks = async (projectId: string): Promise<TaskRecord[]> => {
  const payload = await requestJson<{ tasks: TaskRecord[] }>(`/projects/${projectId}/tasks`);
  return payload.tasks;
};

export const createProjectTask = async (projectId: string, input: { title: string; prompt: string }): Promise<TaskRecord> => {
  const payload = await requestJson<{ task: TaskRecord }>(`/projects/${projectId}/tasks`, {
    method: "POST",
    body: JSON.stringify(input)
  });
  return payload.task;
};

export const createProjectWithInitialTask = async (input: CreateProjectInput): Promise<CreateProjectResult> => {
  const projectPayload = await requestJson<{ project: ProjectRecord }>("/projects", {
    method: "POST",
    body: JSON.stringify(input)
  });

  const taskPayload = await requestJson<{ task: TaskRecord }>(`/projects/${projectPayload.project.projectId}/tasks`, {
    method: "POST",
    body: JSON.stringify({
      title: "生成初始版本",
      prompt: input.prompt
    })
  });

  return {
    project: projectPayload.project,
    task: taskPayload.task
  };
};

export const runTaskCommand = async (taskId: string, command: string): Promise<RunCommandResult> =>
  requestJson<RunCommandResult>(`/tasks/${taskId}/run-command`, {
    method: "POST",
    body: JSON.stringify({ command })
  });

export const runTaskWithAi = async (taskId: string, prompt?: string): Promise<AiRunResult> =>
  requestJson<AiRunResult>(`/tasks/${taskId}/ai-run`, {
    method: "POST",
    body: JSON.stringify(prompt ? { prompt } : {})
  });

export const runTaskWithAiPlan = async (taskId: string, prompt?: string): Promise<AiPlanResult> =>
  requestJson<AiPlanResult>(`/tasks/${taskId}/ai-plan`, {
    method: "POST",
    body: JSON.stringify(prompt ? { prompt } : {})
  });

export const runProjectAiChat = async (projectId: string, input: { prompt: string; mode?: "plan" | "run" }): Promise<ProjectAiChatResult> =>
  requestJson<ProjectAiChatResult>(`/projects/${projectId}/ai-chat`, {
    method: "POST",
    body: JSON.stringify(input)
  });

export const readTaskLogs = async (taskId: string): Promise<TaskLogsResult> =>
  requestJson<TaskLogsResult>(`/tasks/${taskId}/logs?limit=50`);

export const readTaskConversations = async (taskId: string, limit = 100): Promise<TaskConversationResult> =>
  requestJson<TaskConversationResult>(`/tasks/${taskId}/conversations?limit=${limit}`);

export interface TaskConversationStreamSubscription {
  close: () => void;
}

export interface SubscribeTaskConversationsOptions {
  afterId?: number;
  pollIntervalMs?: number;
  maxDurationMs?: number;
  onConversation: (payload: TaskConversationStreamResult) => void;
  onError?: (error: Event) => void;
}

export const subscribeTaskConversations = (
  taskId: string,
  options: SubscribeTaskConversationsOptions
): TaskConversationStreamSubscription => {
  if (typeof window === "undefined" || typeof EventSource === "undefined") {
    throw new Error("EventSource is not supported in this environment");
  }

  const streamPath = `/tasks/${taskId}/conversations/stream`;
  const streamUrl = new URL(apiUrl(streamPath), window.location.origin);
  if (options.afterId !== undefined && options.afterId > 0) {
    streamUrl.searchParams.set("afterId", String(options.afterId));
  }
  if (options.pollIntervalMs !== undefined) {
    streamUrl.searchParams.set("pollIntervalMs", String(options.pollIntervalMs));
  }
  if (options.maxDurationMs !== undefined) {
    streamUrl.searchParams.set("maxDurationMs", String(options.maxDurationMs));
  }

  const source = new EventSource(streamUrl.toString());
  const handleConversationEvent = (event: MessageEvent<string>) => {
    if (!event.data) {
      return;
    }
    try {
      const payload = JSON.parse(event.data) as TaskConversationStreamResult;
      if (Array.isArray(payload.messages)) {
        options.onConversation(payload);
      }
    } catch (_error) {
      // ignore malformed stream payloads
    }
  };

  source.addEventListener("conversation", (event) => handleConversationEvent(event as MessageEvent<string>));
  source.onerror = (event) => {
    if (options.onError) {
      options.onError(event);
    }
  };

  return {
    close: () => {
      source.close();
    }
  };
};

export const listTaskFiles = async (taskId: string, path = "."): Promise<TaskFilesResult> =>
  requestJson<TaskFilesResult>(`/tasks/${taskId}/files/list?path=${encodeURIComponent(path)}`);

export const readTaskFile = async (taskId: string, path: string): Promise<TaskFileContentResult> =>
  requestJson<TaskFileContentResult>(`/tasks/${taskId}/files/read?path=${encodeURIComponent(path)}`);

export const writeTaskFile = async (taskId: string, path: string, content: string): Promise<TaskFileWriteResult> =>
  requestJson<TaskFileWriteResult>(`/tasks/${taskId}/files/write`, {
    method: "POST",
    body: JSON.stringify({ path, content })
  });

export const readTaskPreview = async (taskId: string, path = "index.html"): Promise<TaskPreviewResult> =>
  requestJson<TaskPreviewResult>(`/tasks/${taskId}/preview?path=${encodeURIComponent(path)}`);

export const deployTask = async (taskId: string, target = "k8s-sandbox"): Promise<TaskDeploymentResult> =>
  requestJson<TaskDeploymentResult>(`/tasks/${taskId}/deploy`, {
    method: "POST",
    body: JSON.stringify({ target })
  });

export const readLatestTaskDeployment = async (taskId: string): Promise<TaskDeploymentResult> =>
  requestJson<TaskDeploymentResult>(`/tasks/${taskId}/deployments/latest`);

export const readTaskDeploymentDetail = async (taskId: string, deploymentId: string): Promise<TaskDeploymentDetailResult> =>
  requestJson<TaskDeploymentDetailResult>(`/tasks/${taskId}/deployments/${encodeURIComponent(deploymentId)}`);

export const readTaskDeploymentHistory = async (taskId: string, limit = 20): Promise<TaskDeploymentHistoryResult> =>
  requestJson<TaskDeploymentHistoryResult>(`/tasks/${taskId}/deployments?limit=${limit}`);

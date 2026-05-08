export type Provider = "codex" | "claude"

export interface ProjectCardView {
  projectId: string
  name: string
  description: string
  provider: Provider
  runnerMode: string
  projectStatus: string
  sandboxStatus: string
  lastError?: string | null
  lastEditedAt: string
}

export interface ProjectListView {
  items: ProjectCardView[]
}

export interface ProjectSessionView {
  project: {
    projectId: string
    name: string
    provider: Provider
    runnerMode: string
    status: string
  }
  session: {
    agentSessionId: string
    agentDialogSessionId: string
    provider: Provider
    runnerMode: string
    sessionStatus: string
    externalSessionId?: string | null
    lastActiveAt: string
  }
  sandbox: {
    opensandboxId: string
    sandboxStatus: string
    workspacePath: string
    agentDialogPublicBaseUrl: string
    expiresAt: string
  }
  runtimeDefaults: {
    model: string
    permissionMode: "default" | "acceptEdits" | "plan" | "bypassPermissions" | string
    thinkingEnabled: boolean
  }
  capabilities: {
    supportsInterrupt: boolean
    supportsApproval: boolean
    supportsReasoning: boolean
    supportsAttachments: boolean
    supportsSlashTools: boolean
  }
  runtimeAccess: {
    authMode: "none" | string
  }
  browserLease: {
    browserClientId: string
    replacedPrevious: boolean
  }
}

export interface FileListView {
  projectId: string
  workspacePath?: string | null
}

export interface AppError extends Error {
  status?: number
  code?: string
}

const CONTROL_PLANE_BASE_URL = import.meta.env.VITE_CONTROL_PLANE_BASE_URL ?? "/api"

export async function listProjects(): Promise<ProjectListView> {
  return request<ProjectListView>("/projects")
}

export async function getProject(projectId: string): Promise<ProjectCardView> {
  return request<ProjectCardView>(`/projects/${projectId}`)
}

export async function createProject(input: {
  name: string
  description: string
  provider: Provider
}): Promise<ProjectCardView> {
  return request<ProjectCardView>("/projects", {
    method: "POST",
    body: JSON.stringify(input),
  })
}

export async function createProjectSession(
  projectId: string,
  input: { browserClientId: string; workspacePath?: string },
): Promise<ProjectSessionView> {
  return request<ProjectSessionView>(`/projects/${projectId}/session`, {
    method: "POST",
    body: JSON.stringify(input),
  })
}

export async function getProjectSession(projectId: string): Promise<ProjectSessionView> {
  return request<ProjectSessionView>(`/projects/${projectId}/session`)
}

export async function listProjectFiles(projectId: string): Promise<FileListView> {
  return request<FileListView>(`/projects/${projectId}/files`)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${CONTROL_PLANE_BASE_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...init.headers,
    },
  })

  if (!response.ok) {
    throw await toAppError(response)
  }

  return response.json() as Promise<T>
}

async function toAppError(response: Response): Promise<AppError> {
  let message = `HTTP ${response.status}`
  let code: string | undefined
  try {
    const body = await response.json()
    message = body?.error?.message ?? body?.message ?? message
    code = body?.error?.code ?? body?.code
  } catch {
    // Keep the HTTP status message when the body is not JSON.
  }
  const error = new Error(message) as AppError
  error.status = response.status
  error.code = code
  return error
}

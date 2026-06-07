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
    availableModels?: string[]
    availableModelOptions?: Array<{
      id: string
      label?: string
      provider?: string
      runnerMode?: string
    }>
    lastActiveAt: string
  }
  sandbox: {
    opensandboxId: string
    sandboxStatus: string
    workspacePath: string
    persistentStorageKind?: string | null
    persistentStorageKey?: string | null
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
    accessToken?: string | null
    expiresAt?: string | null
  }
  browserLease: {
    browserClientId: string
    replacedPrevious: boolean
  }
}

export interface ProjectRuntimeView {
  project: ProjectSessionView["project"]
  sandbox: ProjectSessionView["sandbox"]
  runtimeAccess: ProjectSessionView["runtimeAccess"]
  restoreConfigSync: {
    status: string
    failedCount: number
  }
}

export interface ProjectPreviewView {
  projectId: string
  status: "not_configured" | "starting" | "ready" | "failed" | string
  port?: number | null
  url?: string | null
  source?: string | null
  checkedAt: string
  message?: string | null
}

export interface GitRemoteConfig {
  remoteUrl: string | null
  remoteName: string
  credentialType: "pat" | "password" | "ssh_key" | "none" | string
  credentialConfigured: boolean
  usernameHint?: string | null
  secretHint?: string | null
  configuredAt?: string | null
}

export interface UpdateGitRemoteConfigInput {
  remoteUrl: string
  remoteName: string
  credentialType: string
  username?: string
  credentialSecret?: string
}

export interface AppError extends Error {
  status?: number
  code?: string
}

interface ResultData<T> {
  code: number
  data: T
  message?: string
  expandData?: Record<string, unknown>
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

export async function deleteProject(projectId: string): Promise<void> {
  return request<void>(`/projects/${projectId}`, {
    method: "DELETE",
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

export async function createProjectRuntime(
  projectId: string,
  input: { browserClientId: string; workspacePath?: string },
): Promise<ProjectRuntimeView> {
  return request<ProjectRuntimeView>(`/projects/${projectId}/runtime`, {
    method: "POST",
    body: JSON.stringify(input),
  })
}

export async function getProjectSession(projectId: string): Promise<ProjectSessionView> {
  return request<ProjectSessionView>(`/projects/${projectId}/session`)
}

export async function getProjectPreview(projectId: string, port?: number): Promise<ProjectPreviewView> {
  const query = Number.isFinite(port) && (port as number) > 0 ? `?port=${port}` : ""
  return request<ProjectPreviewView>(`/projects/${projectId}/preview${query}`)
}

export async function getProjectGitRemote(projectId: string): Promise<GitRemoteConfig> {
  return request<GitRemoteConfig>(`/projects/${projectId}/git/remote`)
}

export async function updateProjectGitRemote(
  projectId: string,
  input: UpdateGitRemoteConfigInput,
): Promise<GitRemoteConfig> {
  return request<GitRemoteConfig>(`/projects/${projectId}/git/remote`, {
    method: "PATCH",
    body: JSON.stringify(input),
  })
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
  const body = (await response.json()) as T | ResultData<T>
  if (isResultData(body)) {
    if (body.code === 0) {
      return body.data
    }
    const error = new Error(body.message || "Request failed") as AppError
    error.status = response.status
    error.code = String(body.code)
    throw error
  }
  return body
}

async function toAppError(response: Response): Promise<AppError> {
  let message = `HTTP ${response.status}`
  let code: string | undefined
  try {
    const body = await response.json()
    if (isResultData(body)) {
      message = body.message ?? message
      code = String(body.code)
    } else {
      message = body?.error?.message ?? body?.message ?? message
      code = body?.error?.code ?? body?.code
    }
  } catch {
    // Keep the HTTP status message when the body is not JSON.
  }
  const error = new Error(message) as AppError
  error.status = response.status
  error.code = code
  return error
}

function isResultData<T>(input: unknown): input is ResultData<T> {
  if (!input || typeof input !== "object") {
    return false
  }
  const value = input as Record<string, unknown>
  return typeof value.code === "number" && "data" in value
}

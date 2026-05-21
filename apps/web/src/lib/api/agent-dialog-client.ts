import type { AgentEventEnvelope } from "@/lib/agent-events/event-types"

export interface SendAgentMessageResult {
  accepted: boolean
  runId?: string
  queuedPosition?: number
  effective?: {
    model: string
    permissionMode: string
    thinkingEnabled: boolean
  }
}

export interface AgentDialogSessionRequest {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}

export type LocalIntranetStatus = "disabled" | "waiting" | "connected" | "expired" | "error"

export interface LocalIntranetAllowlistEntry {
  id: string
  protocol: "http" | "https"
  host: string
  port: number
  pathPrefix: string
  methods: string[]
  description?: string
}

export interface LocalIntranetRequestLogItem {
  requestId: string
  time: string
  method: string
  url: string
  status?: number
  durationMs?: number
  source: "ai" | "web-test"
  errorType?: string
}

export interface LocalIntranetGuideSection {
  title: string
  description: string
  steps: string[]
  commands: string[]
}

export interface LocalIntranetGuide {
  schemaVersion: 1
  source: "skill" | "fallback"
  cliInstall: LocalIntranetGuideSection
  usage: LocalIntranetGuideSection
}

export interface LocalIntranetCliDownloadItem {
  platform: string
  label: string
  fileName: string
  url: string
}

export interface LocalIntranetCliDownloads {
  downloadBaseUrl: string | null
  downloads: LocalIntranetCliDownloadItem[]
}

export interface LocalIntranetState {
  sessionId: string
  status: LocalIntranetStatus
  webSocketPath?: string | null
  connectorName?: string | null
  leaseExpiresAt?: string | null
  allowlist: LocalIntranetAllowlistEntry[]
  requests: LocalIntranetRequestLogItem[]
  guide?: LocalIntranetGuide
  cliDownloads?: LocalIntranetCliDownloads
}

export interface AgentDialogSessionView {
  agentSessionId: string
  agentDialogSessionId: string
  externalSessionId?: string | null
  projectId: string
  provider: "codex" | "claude" | "fake" | string
  runnerMode: string
  workspacePath: string
  stateRoot: string
  defaults: {
    model: string
    permissionMode: "default" | "acceptEdits" | "plan" | "bypassPermissions" | string
    thinkingEnabled: boolean
  }
  permissionMode: string
  modeVersion: number
  availableModels: string[]
  availableModelOptions?: ProviderModel[]
  gateway: {
    enabled: boolean
    source: string
    baseUrl?: string
  }
}

export interface ProcessQueueView {
  processState: string
  activeRun: null | {
    runId: string
    messageId: string
    status: string
    startedAt: string
    deadlineAt?: string
  }
  queuedCount: number
  queuedMessages: Array<{
    runId: string
    messageId: string
    textPreview?: string
    status: "queued"
    queuedAt: string
    position: number
  }>
  lastRun: null | {
    runId: string
    messageId: string
    status: string
    finishedAt: string
    reason?: string
  }
  updatedAt: string
}

export interface CancelQueuedRunResult {
  cancelled: boolean
  runId?: string
  reason?: string
}

export interface WorkspaceFileEntry {
  path: string
  name: string
  type: "file" | "directory" | string
  sizeBytes: number
  modifiedAt?: string | null
  depth: number
}

export interface WorkspaceFileList {
  sessionId: string
  workspacePath: string
  directoryPath?: string
  entries: WorkspaceFileEntry[]
  refreshedAt: string
  truncated?: boolean
}

export interface WorkspaceFileRead {
  path: string
  content: string
  encoding: string
  truncated: boolean
  sizeBytes: number
}

export interface WorkspaceMutationResult {
  path: string
  name: string
  type: "file" | "directory"
  sizeBytes: number
  modifiedAt: string
}

export interface WorkspaceDeleteResult {
  path: string
  deleted: true
}

export interface WorkspaceUploadResult {
  files: WorkspaceMutationResult[]
}

export type WorkspaceFilePreviewKind =
  | "code"
  | "markdown"
  | "text"
  | "image"
  | "pdf"
  | "spreadsheet"
  | "document"
  | "binary"
  | "unsupported"

export interface WorkspaceFilePreview {
  path: string
  name: string
  extension: string
  mimeType?: string
  sizeBytes: number
  modifiedAt: string
  kind: WorkspaceFilePreviewKind
  language?: string
  truncated: boolean
  preview:
    | { type: "code"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "markdown"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "text"; content: string; encoding: "utf-8"; maxBytes: number }
    | { type: "pdf"; url: string }
    | { type: "image"; url: string; width?: number; height?: number }
    | {
        type: "spreadsheet"
        sheets: Array<{
          name: string
          rows: string[][]
          rowCount?: number
          columnCount?: number
          truncated: boolean
        }>
        activeSheet: string
        maxRows: number
        maxColumns: number
      }
    | { type: "document"; content: string; format: "docx" | "doc" | "unknown"; truncated: boolean; maxChars: number }
    | {
        type: "unsupported"
        reason: "binary" | "too_large" | "unsupported_extension" | "parser_unavailable" | "parse_failed"
        message: string
      }
}

export type WorkspaceGitFileStatus = "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "unknown"

export interface WorkspaceGitStatusFile {
  path: string
  status: WorkspaceGitFileStatus
  staged: boolean
  unstaged: boolean
}

export interface WorkspaceGitStatus {
  sessionId: string
  workspacePath: string
  git: {
    available: boolean
    isRepo: boolean
    branch: string | null
    head: string | null
    clean: boolean
  }
  files: WorkspaceGitStatusFile[]
  observedChanges?: WorkspaceChangedFile[]
  refreshedAt: string
}

export interface WorkspaceGitDiff {
  path: string
  status: WorkspaceGitFileStatus | "unknown"
  diff: string
  truncated: boolean
  maxBytes: number
}

export interface WorkspaceGitCommit {
  hash: string
  message: string
  authorName: string
  authorEmail: string
  committedAt: string
}

export interface WorkspaceGitLog {
  commits: WorkspaceGitCommit[]
}

export interface WorkspaceGitCommitDiff {
  hash: string
  files: Array<{
    path: string
    status: string
  }>
  diff: string
  truncated: boolean
  maxBytes: number
}

export interface WorkspaceChangedFile {
  path: string
  changeType: "created" | "updated" | "deleted"
  source: "provider" | "observer" | "git_status"
  gitStatus?: WorkspaceGitFileStatus
  sizeBytes?: number
  modifiedAt?: string
  firstSeenAt?: string
  lastSeenAt?: string
}

export interface WorkspaceChanges {
  sessionId: string
  workspacePath: string
  changes: WorkspaceChangedFile[]
  refreshedAt: string
}

export type TerminalProcessStatus = "running" | "exited" | "killed" | "failed"

export interface CreateTerminalResponse {
  terminalId: string
  cwd: string
  status: TerminalProcessStatus
  webSocketUrl: string
}

export type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" }

export type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: TerminalProcessStatus; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" }

export interface AgentTranscriptPage {
  fromSeq: number | null
  toSeq: number | null
  prevCursor: string | null
  nextCursor: string | null
  hasMoreBefore: boolean
  hasMoreAfter: boolean
}

export interface AgentTranscript {
  sessionId: string
  events: AgentEventEnvelope[]
  latestSeq: number
  hasMore: boolean
  page?: AgentTranscriptPage
}

export interface SessionMetadataSummary {
  messageCount: number
  lastMessageAt?: string
  lastUserMessage?: string
  lastAssistantMessage?: string
}

export interface SessionMetadata {
  agentSessionId: string
  agentDialogSessionId: string
  externalSessionId: string | null
  provider: string
  runnerMode: string
  title: string
  titleSource: "first_user_message" | "manual" | "fallback"
  starred: boolean
  archived: boolean
  createdAt: string
  updatedAt: string
  lastSeenAt: string
  summary: SessionMetadataSummary
}

export interface SessionMetadataList {
  sessions: SessionMetadata[]
}

export interface RuntimeConfigItem {
  configType: string
  configData: Record<string, unknown> & { configKey: string }
  restorePolicy: string
  updatedAt?: string
  sync: {
    status: "synced" | "unsynced" | "failed" | "disabled" | string
    lastSyncedAt?: string
    lastSyncError?: string
  }
}

export interface RuntimeConfigList {
  sessionId: string
  configs: RuntimeConfigItem[]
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

export interface RuntimeConfigSyncResult {
  sessionId: string
  attemptedCount: number
  callback: {
    accepted?: boolean
    disabled?: boolean
    status?: number
    message?: string
  }
}

export type RunProfileType = "frontend" | "backend" | "docs" | "worker" | "database" | "custom"
export type RunProfileStatus = "idle" | "starting" | "running" | "stopped" | "failed"

export interface RunProfile {
  profileId: string
  name: string
  type: RunProfileType
  cwd: string
  description?: string
  primaryPreview?: boolean
  runtimeRequirements?: {
    node?: string | null
    packageManager?: string | null
    java?: string | null
    python?: string | null
    go?: string | null
    systemPackages?: string[]
    detectCommand?: string | null
  }
  installCommand?: string
  buildCommand?: string
  startCommand: string
  stopCommand?: string
  preRestartCommand?: string
  envFilePaths?: string[]
  env?: Array<{
    name: string
    value?: string | null
    secret?: boolean
    source?: string
    required?: boolean
  }>
  ports: Array<{
    containerPort: number
    protocol: "http" | "https" | "tcp" | string
    preview?: boolean
    path?: string
  }>
  healthCheck: {
    type: "http" | "tcp" | "command" | string
    url?: string
    command?: string
    expectedStatus?: number
    intervalSeconds?: number
    failureThreshold?: number
  }
  dependencies?: string[]
  runMode: "manual" | "long_running"
  autoRestart?: boolean
  watchChanges?: boolean
  watchScopes?: string[]
  watchDebounceSeconds?: number
  changeRedeployPolicy?: string
  maxRestartAttempts?: number
  failureAction?: string
  aiRepairPolicy?: string
  logRetentionLines?: number
}

export interface RunProfileIndex {
  schemaVersion: 1
  generatedBy: string
  updatedAt: string
  profiles: RunProfile[]
}

export interface RunProfileRuntimeStateRecord {
  profileId: string
  status: RunProfileStatus
  pid?: number
  startedAt?: string
  stoppedAt?: string
  updatedAt: string
  exitCode?: number | null
  signal?: string | null
  url?: string | null
  error?: string | null
  logs: string[]
}

export interface RunProfileRuntimeState {
  schemaVersion: 1
  updatedAt: string
  profiles: Record<string, RunProfileRuntimeStateRecord>
}

export interface RunProfileList {
  sessionId: string
  index: RunProfileIndex
  runtimeState: RunProfileRuntimeState
}

export interface UpdateSessionMetadataPatch {
  title?: string
  starred?: boolean
  archived?: boolean
}

export interface UploadedFile {
  uploadId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  sha256: string
  storage: {
    kind: "agent_state"
    relativePath: string
  }
  createdAt: string
}

export interface UploadSessionFilesResult {
  sessionId: string
  uploads: UploadedFile[]
}

export interface ProviderModel {
  id: string
  label?: string
  provider: "codex" | "claude" | "fake" | string
  runnerMode: string
}

export interface ProviderCapabilities {
  approval: boolean
  interrupt: boolean
  thinking: boolean
  dynamicModel: boolean
  slashCommands: boolean
  attachments: boolean
}

export interface ProviderCatalogItem {
  id: "codex" | "claude" | "fake" | string
  displayName: string
  defaultRunnerMode: string
  installed: boolean
  authenticated: boolean
  enabled: boolean
  defaultModel: string
  models: ProviderModel[]
  capabilities: ProviderCapabilities
  statusMessage?: string | null
}

export interface ProviderCatalog {
  providers: ProviderCatalogItem[]
}

export interface InterruptAgentRunResult {
  interrupted: boolean
  runId?: string
  reason?: string
}

export interface ResolveApprovalResult {
  accepted: boolean
  approvalId: string
  decision: "approved" | "denied" | "approve_accept_edits"
  permissionMode?: "default" | "acceptEdits" | "plan" | "bypassPermissions"
  modeVersion?: number
}

export interface SetPermissionModeResult {
  permissionMode: "default" | "acceptEdits" | "plan" | "bypassPermissions"
  modeVersion: number
}

export interface SetModelResult {
  model: string
}

export interface AgentSkillSummary {
  skillCode: string
  displayName: string
  description: string
  sourceType: "official" | "community"
  category: { categoryCode: string; displayName: string }
  latestVersionName: string
  installed: boolean
  installedVersionName?: string
  updateAvailable: boolean
  installStatus: "not_installed" | "installed" | "update_available" | "degraded"
}

export interface AgentSkillCatalog {
  source: "control_plane" | "unconfigured"
  message?: string
  skills: AgentSkillSummary[]
}

export interface SendAgentMessageInput {
  messageId?: string
  deferred?: boolean
  input: {
    text: string
    attachments?: UploadedFile[]
  }
  overrides?: {
    model?: string
    permissionMode?: "default" | "acceptEdits" | "plan" | "bypassPermissions"
    thinkingEnabled?: boolean
  }
  client?: {
    browserClientId?: string
  }
}

export async function sendAgentMessage(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  message: SendAgentMessageInput
}): Promise<SendAgentMessageResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/messages`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify(input.message),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `消息发送失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<SendAgentMessageResult>
}

export async function createAgentDialogSession(input: {
  agentDialogBaseUrl: string
  projectId: string
  agentSessionId: string
  provider: "codex" | "claude" | "fake" | string
  runnerMode: string
  workspacePath: string
  stateRoot: string
  defaults: {
    model: string
    permissionMode: "default" | "acceptEdits" | "plan" | "bypassPermissions"
    thinkingEnabled: boolean
  }
  requestedSessionId?: string
  externalSessionId?: string | null
  restorePolicy?: "create" | "restore_or_create"
  accessToken?: string
}): Promise<AgentDialogSessionView> {
  const response = await fetch(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions`, {
    method: "POST",
    ...authInit(input.accessToken),
    headers: {
      ...authInit(input.accessToken).headers,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      projectId: input.projectId,
      agentSessionId: input.agentSessionId,
      provider: input.provider,
      runnerMode: input.runnerMode,
      workspacePath: input.workspacePath,
      stateRoot: input.stateRoot,
      defaults: input.defaults,
      requestedSessionId: input.requestedSessionId,
      externalSessionId: input.externalSessionId,
      restorePolicy: input.restorePolicy ?? "create",
    }),
  })

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `agent-dialog session 创建失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<AgentDialogSessionView>
}

export async function uploadSessionFiles(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  files: File[]
  accessToken?: string
}): Promise<UploadSessionFilesResult> {
  const formData = new FormData()
  for (const file of input.files) {
    formData.append("file", file)
  }
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/uploads`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      body: formData,
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `附件上传失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<UploadSessionFilesResult>
}

export async function interruptAgentRun(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<InterruptAgentRunResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/interrupt`,
    {
      method: "POST",
      ...authInit(input.accessToken),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `中断失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<InterruptAgentRunResult>
}

export async function resolveApproval(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  approvalId: string
  decision: "approved" | "denied" | "approve_accept_edits"
  comment?: string
  browserClientId?: string
  accessToken?: string
}): Promise<ResolveApprovalResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/approvals/${input.approvalId}`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        decision: input.decision,
        comment: input.comment,
        client: input.browserClientId ? { browserClientId: input.browserClientId } : undefined,
      }),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `审批操作失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<ResolveApprovalResult>
}

export async function setAgentPermissionMode(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  permissionMode: "default" | "acceptEdits" | "plan" | "bypassPermissions"
  accessToken?: string
}): Promise<SetPermissionModeResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/mode`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        permissionMode: input.permissionMode,
      }),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `权限模式切换失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<SetPermissionModeResult>
}

export async function setAgentModel(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  model: string
  accessToken?: string
}): Promise<SetModelResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/model`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: input.model,
      }),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `模型切换失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<SetModelResult>
}

export async function getProcessQueue(input: AgentDialogSessionRequest): Promise<ProcessQueueView> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/queue`,
    authInit(input.accessToken),
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `队列状态读取失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<ProcessQueueView>
}

export async function cancelQueuedRun(
  input: AgentDialogSessionRequest & { runId: string },
): Promise<CancelQueuedRunResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/queue/${input.runId}`,
    {
      method: "DELETE",
      ...authInit(input.accessToken),
    },
  )

  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `取消排队失败：HTTP ${response.status}`)
  }

  return response.json() as Promise<CancelQueuedRunResult>
}

export function createAgentEventSource(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  browserClientId: string
  accessToken?: string
}) {
  const url = new URL(
    joinAgentDialogUrl(input.agentDialogBaseUrl, `/v1/sessions/${input.agentDialogSessionId}/events/stream`),
  )
  url.searchParams.set("browserClientId", input.browserClientId)
  if (input.accessToken) {
    url.searchParams.set("accessToken", input.accessToken)
  }
  return new EventSource(url)
}

export async function listWorkspaceFiles(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  showHiddenFiles?: boolean
  path?: string
}): Promise<WorkspaceFileList> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files`,
  )
  if (input.path) {
    url.searchParams.set("path", input.path)
  }
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `文件列表读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceFileList>
}

export async function readWorkspaceFile(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  path: string
  accessToken?: string
  showHiddenFiles?: boolean
}): Promise<WorkspaceFileRead> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/read`,
  )
  url.searchParams.set("path", input.path)
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `文件读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceFileRead>
}

export async function previewWorkspaceFile(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  path: string
  accessToken?: string
  showHiddenFiles?: boolean
}): Promise<WorkspaceFilePreview> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/preview`,
  )
  url.searchParams.set("path", input.path)
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `文件预览失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceFilePreview>
}

export async function writeWorkspaceTextFile(input: WorkspaceMutationRequest & { content: string }): Promise<WorkspaceMutationResult> {
  const response = await fetch(
    workspaceFilesUrl(input),
    jsonAuthInit("PUT", input.accessToken, { path: input.path, content: input.content, encoding: "utf-8" }),
  )
  return parseWorkspaceMutationResponse(response, "文件保存失败")
}

export async function createWorkspaceFile(
  input: WorkspaceMutationRequest & { content?: string; overwrite?: boolean },
): Promise<WorkspaceMutationResult> {
  const response = await fetch(
    workspaceFilesUrl(input),
    jsonAuthInit("POST", input.accessToken, {
      path: input.path,
      content: input.content ?? "",
      encoding: "utf-8",
      overwrite: input.overwrite,
    }),
  )
  return parseWorkspaceMutationResponse(response, "文件创建失败")
}

export async function createWorkspaceDirectory(input: WorkspaceMutationRequest): Promise<WorkspaceMutationResult> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/directories`,
  )
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const response = await fetch(url, jsonAuthInit("POST", input.accessToken, { path: input.path }))
  return parseWorkspaceMutationResponse(response, "文件夹创建失败")
}

export async function moveWorkspaceEntry(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  showHiddenFiles?: boolean
  fromPath: string
  toPath: string
  overwrite?: boolean
}): Promise<WorkspaceMutationResult> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/move`,
  )
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const response = await fetch(
    url,
    jsonAuthInit("PATCH", input.accessToken, {
      fromPath: input.fromPath,
      toPath: input.toPath,
      overwrite: input.overwrite,
    }),
  )
  return parseWorkspaceMutationResponse(response, "文件重命名失败")
}

export async function deleteWorkspaceEntry(
  input: WorkspaceMutationRequest & { recursive?: boolean },
): Promise<WorkspaceDeleteResult> {
  const response = await fetch(
    workspaceFilesUrl(input),
    jsonAuthInit("DELETE", input.accessToken, { path: input.path, recursive: input.recursive }),
  )
  return parseWorkspaceMutationResponse(response, "文件删除失败")
}

export async function uploadWorkspaceFiles(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  showHiddenFiles?: boolean
  directoryPath: string
  files: File[]
  overwrite?: boolean
}): Promise<WorkspaceUploadResult> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files/upload`,
  )
  if (input.directoryPath) {
    url.searchParams.set("directory", input.directoryPath)
  }
  if (input.overwrite) {
    url.searchParams.set("overwrite", "true")
  }
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  const formData = new FormData()
  for (const file of input.files) {
    formData.append("files", file)
  }
  const response = await fetch(url, {
    method: "POST",
    ...authInit(input.accessToken),
    body: formData,
  })
  return parseWorkspaceMutationResponse(response, "文件上传失败")
}

export function resolveWorkspaceRawFileUrl(input: {
  agentDialogBaseUrl: string
  rawPath: string
  accessToken?: string
}): string {
  const url = new URL(joinAgentDialogUrl(input.agentDialogBaseUrl, input.rawPath))
  if (input.accessToken) {
    url.searchParams.set("accessToken", input.accessToken)
  }
  return url.toString()
}

interface WorkspaceMutationRequest {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  showHiddenFiles?: boolean
  path: string
}

function workspaceFilesUrl(input: Pick<WorkspaceMutationRequest, "agentDialogBaseUrl" | "agentDialogSessionId" | "showHiddenFiles">) {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/files`)
  if (input.showHiddenFiles) {
    url.searchParams.set("showHidden", "true")
  }
  return url
}

function jsonAuthInit(method: string, accessToken: string | undefined, body: unknown): RequestInit {
  const auth = authInit(accessToken)
  return {
    method,
    ...auth,
    headers: {
      ...(auth.headers ?? {}),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  }
}

async function parseWorkspaceMutationResponse<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `${fallback}：HTTP ${response.status}`)
  }
  return response.json() as Promise<T>
}

export async function getWorkspaceGitStatus(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<WorkspaceGitStatus> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/status`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `git status 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceGitStatus>
}

export async function ensureWorkspaceGitRepository(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<WorkspaceGitStatus> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/ensure`,
    {
      method: "POST",
      ...authInit(input.accessToken),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `git ensure 执行失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceGitStatus>
}

export async function getWorkspaceGitDiff(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  path: string
  accessToken?: string
}): Promise<WorkspaceGitDiff> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/diff`,
  )
  url.searchParams.set("path", input.path)
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `git diff 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceGitDiff>
}

export async function getWorkspaceGitLog(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  limit?: number
  accessToken?: string
}): Promise<WorkspaceGitLog> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/log`,
  )
  if (input.limit !== undefined) {
    url.searchParams.set("limit", String(input.limit))
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `git log 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceGitLog>
}

export async function getWorkspaceGitCommitDiff(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  hash: string
  accessToken?: string
}): Promise<WorkspaceGitCommitDiff> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/git/commit`,
  )
  url.searchParams.set("hash", input.hash)
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `git commit diff 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceGitCommitDiff>
}

export async function listWorkspaceChanges(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<WorkspaceChanges> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/workspace/changes`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `workspace 变更读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<WorkspaceChanges>
}

export async function createWorkspaceTerminal(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
  cwd?: string
  cols?: number
  rows?: number
}): Promise<CreateTerminalResponse> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/terminals`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        cwd: input.cwd,
        cols: input.cols,
        rows: input.rows,
        shell: "default",
      }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `终端创建失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<CreateTerminalResponse>
}

export async function deleteWorkspaceTerminal(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  terminalId: string
  accessToken?: string
}): Promise<void> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/terminals/${input.terminalId}`,
    {
      method: "DELETE",
      ...authInit(input.accessToken),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `终端关闭失败：HTTP ${response.status}`)
  }
}

export function buildWorkspaceTerminalWebSocketUrl(input: {
  agentDialogBaseUrl: string
  webSocketUrl: string
  accessToken?: string
}): string {
  const url = new URL(joinAgentDialogUrl(input.agentDialogBaseUrl, input.webSocketUrl))
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  if (input.accessToken) {
    url.searchParams.set("accessToken", input.accessToken)
  }
  return url.toString()
}

export async function loadAgentTranscript(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  direction?: "backward" | "forward"
  beforeSeq?: number
  afterSeq?: number
  limit?: number
  accessToken?: string
}): Promise<AgentTranscript> {
  const url = new URL(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/transcript`,
  )
  if (input.afterSeq !== undefined) {
    url.searchParams.set("afterSeq", String(input.afterSeq))
  }
  if (input.direction !== undefined) {
    url.searchParams.set("direction", input.direction)
  }
  if (input.beforeSeq !== undefined) {
    url.searchParams.set("beforeSeq", String(input.beforeSeq))
  }
  if (input.limit !== undefined) {
    url.searchParams.set("limit", String(input.limit))
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `transcript 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<AgentTranscript>
}

export async function listSessionMetadata(input: {
  agentDialogBaseUrl: string
  projectId?: string
  includeArchived?: boolean
  limit?: number
  accessToken?: string
}): Promise<SessionMetadataList> {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions`)
  if (input.projectId) {
    url.searchParams.set("projectId", input.projectId)
  }
  if (input.includeArchived !== undefined) {
    url.searchParams.set("includeArchived", String(input.includeArchived))
  }
  if (input.limit !== undefined) {
    url.searchParams.set("limit", String(input.limit))
  }
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `session metadata 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<SessionMetadataList>
}

export async function listRuntimeConfigs(input: AgentDialogSessionRequest): Promise<RuntimeConfigList> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/runtime-configs`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `runtime config 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RuntimeConfigList>
}

export async function upsertRuntimeConfig(
  input: AgentDialogSessionRequest & {
    configType: string
    configData: Record<string, unknown> & { configKey: string }
    restorePolicy?: "sandbox_local" | "inject_on_sandbox_create" | "disabled"
  },
): Promise<{ sessionId: string; config: RuntimeConfigItem }> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/runtime-configs`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        configType: input.configType,
        configData: input.configData,
        restorePolicy: input.restorePolicy ?? "sandbox_local",
      }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `runtime config 保存失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<{ sessionId: string; config: RuntimeConfigItem }>
}

export async function syncRuntimeConfigs(
  input: AgentDialogSessionRequest & {
    configs?: Array<{ configType: string; configKey: string }>
  },
): Promise<RuntimeConfigSyncResult> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/runtime-configs/sync`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({ configs: input.configs }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `runtime config 同步失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RuntimeConfigSyncResult>
}

export async function getSessionMetadata(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  accessToken?: string
}): Promise<SessionMetadata> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/metadata`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `session metadata 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<SessionMetadata>
}

export async function updateSessionMetadata(input: {
  agentDialogBaseUrl: string
  agentDialogSessionId: string
  patch: UpdateSessionMetadataPatch
  accessToken?: string
}): Promise<SessionMetadata> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/metadata`,
    {
      method: "PATCH",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify(input.patch),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `session metadata 更新失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<SessionMetadata>
}

export async function listProviders(input: {
  agentDialogBaseUrl: string
  accessToken?: string
}): Promise<ProviderCatalog> {
  const response = await fetch(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/providers`, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `provider catalog 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<ProviderCatalog>
}

export async function listSkills(input: AgentDialogSessionRequest): Promise<AgentSkillCatalog> {
  const url = new URL(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/skills`)
  url.searchParams.set("sessionId", input.agentDialogSessionId)
  const response = await fetch(url, authInit(input.accessToken))
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `skill catalog 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<AgentSkillCatalog>
}

export async function getLocalIntranet(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `内网穿透状态读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function createLocalIntranetLease(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet/leases`,
    { method: "POST", ...authInit(input.accessToken) },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `连接命令创建失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function revokeLocalIntranetLease(input: AgentDialogSessionRequest): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet/leases/current`,
    { method: "DELETE", ...authInit(input.accessToken) },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Lease 撤销失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function saveLocalIntranetAllowlist(
  input: AgentDialogSessionRequest & { allowlist: LocalIntranetAllowlistEntry[] },
): Promise<LocalIntranetState> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/local-intranet/allowlist`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({ allowlist: input.allowlist }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Allowlist 保存失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<LocalIntranetState>
}

export async function listRunProfiles(input: AgentDialogSessionRequest): Promise<RunProfileList> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles`,
    authInit(input.accessToken),
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Run Profile 读取失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RunProfileList>
}

export async function saveRunProfiles(
  input: AgentDialogSessionRequest & { index: RunProfileIndex },
): Promise<RunProfileList> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles`,
    {
      method: "PUT",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify({ index: input.index }),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Run Profile 保存失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<RunProfileList>
}

export async function startRunProfile(
  input: AgentDialogSessionRequest & { profileId: string },
): Promise<{ sessionId: string; profileId: string; state: RunProfileRuntimeStateRecord }> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles/${input.profileId}/start`,
    {
      method: "POST",
      ...authInit(input.accessToken),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Run Profile 启动失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<{ sessionId: string; profileId: string; state: RunProfileRuntimeStateRecord }>
}

export async function stopRunProfile(
  input: AgentDialogSessionRequest & { profileId: string },
): Promise<{ sessionId: string; profileId: string; state: RunProfileRuntimeStateRecord }> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/run-profiles/${input.profileId}/stop`,
    {
      method: "POST",
      ...authInit(input.accessToken),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `Run Profile 停止失败：HTTP ${response.status}`)
  }
  return response.json() as Promise<{ sessionId: string; profileId: string; state: RunProfileRuntimeStateRecord }>
}

export async function installSkill(
  input: AgentDialogSessionRequest & { skillCode: string; version?: string },
): Promise<AgentSkillSummary> {
  const response = await fetch(
    `${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/skills/${input.skillCode}/install`,
    {
      method: "POST",
      ...authInit(input.accessToken),
      headers: {
        ...authInit(input.accessToken).headers,
        "content-type": "application/json",
      },
      body: JSON.stringify(input.version ? { version: input.version } : {}),
    },
  )
  if (!response.ok) {
    const body = await response.json().catch(() => undefined)
    throw new Error(body?.error?.message ?? `skill 安装失败：HTTP ${response.status}`)
  }
  const result = await response.json() as {
    installed: {
      skillCode: string
      displayName: string
      description: string
      sourceType: "official" | "community"
      category: { categoryCode: string; displayName: string }
      versionName: string
    }
  }
  return {
    skillCode: result.installed.skillCode,
    displayName: result.installed.displayName,
    description: result.installed.description,
    sourceType: result.installed.sourceType,
    category: result.installed.category,
    latestVersionName: result.installed.versionName,
    installed: true,
    installedVersionName: result.installed.versionName,
    updateAvailable: false,
    installStatus: "installed",
  }
}

export function parseAgentEvent(raw: MessageEvent<string>): AgentEventEnvelope {
  return JSON.parse(raw.data) as AgentEventEnvelope
}

function trimTrailingSlash(value: string) {
  return resolveBrowserReachableAgentDialogBaseUrl(value).replace(/\/$/, "")
}

function joinAgentDialogUrl(agentDialogBaseUrl: string, path: string) {
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("ws://") || path.startsWith("wss://")) {
    return path
  }
  const baseUrl = trimTrailingSlash(agentDialogBaseUrl)
  return path.startsWith("/") ? `${baseUrl}${path}` : `${baseUrl}/${path}`
}

function resolveBrowserReachableAgentDialogBaseUrl(value: string) {
  const trimmed = value.replace(/\/$/, "")
  if (typeof window === "undefined") {
    return trimmed
  }
  if (trimmed.startsWith("/")) {
    return `${window.location.origin}${trimmed}`
  }
  try {
    const url = new URL(trimmed)
    // OpenSandbox SDK endpoints are often generated from the cluster-internal
    // service URL. Browser clients cannot resolve `*.svc.cluster.local`, so the
    // deployed Web app routes them through the same-origin nginx proxy.
    if (url.hostname.endsWith(".svc.cluster.local") && url.pathname.startsWith("/sandboxes/")) {
      return `${window.location.origin}/opensandbox${url.pathname}`
    }
  } catch {
    // Keep the original value for relative URLs or malformed values; fetch will
    // surface a normal request error to the UI.
  }
  return trimmed
}

function authInit(accessToken?: string): Pick<RequestInit, "headers"> {
  if (!accessToken) {
    return {}
  }
  return {
    headers: {
      authorization: `Bearer ${accessToken}`,
    },
  }
}

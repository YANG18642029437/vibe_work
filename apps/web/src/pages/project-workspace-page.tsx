import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Bot, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { AgentDialogPanel } from "@/components/chat/agent-dialog-panel"
import { SessionHistoryPanel } from "@/components/chat/session-history-panel"
import { type OpenedWorkspaceFile, WorkspaceFilesPanel } from "@/components/files/workspace-files-panel"
import { LocalIntranetPanel } from "@/components/local-intranet/local-intranet-panel"
import { RuntimePreviewPanel } from "@/components/preview/runtime-preview-panel"
import { AGENT_DIALOG_SETTINGS_TAB, EDITOR_TAB, fileTabId, LOCAL_INTRANET_TAB, RUNTIME_PREVIEW_TAB, TERMINAL_TAB, VERSION_CONTROL_TAB, WORKSPACE_PREVIEW_SETTINGS_TAB, WORKSPACE_TOOL_HUB_TAB } from "@/components/preview/runtime-preview-tabs"
import type { OpenedPreviewFile } from "@/components/preview/runtime-preview-panel"
import { matchProfilesForChangedPaths, profilesToStartOnWorkspaceOpen } from "@/components/preview/run-profile-policies"
import { buildRuntimePreviewTargets } from "@/components/preview/runtime-preview-targets"
import { WorkspacePreviewSettingsPanel } from "@/components/preview/workspace-preview-settings-panel"
import { TerminalPanel } from "@/components/terminal/terminal-panel"
import { TerminalSessionProvider } from "@/components/terminal/terminal-session-provider"
import { AgentDialogSettingsPanel, type WorkspaceToolId, WorkspaceToolHub } from "@/components/tools/workspace-tool-hub"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAgentSessionStream } from "@/hooks/use-agent-session-stream"
import { useAgentSkills } from "@/hooks/use-agent-skills"
import { useAgentProviderCatalog } from "@/hooks/use-agent-provider-catalog"
import { useLocalIntranet } from "@/hooks/use-local-intranet"
import { useProjectWorkspaceSession } from "@/hooks/use-project-workspace-session"
import { useRunProfiles } from "@/hooks/use-run-profiles"
import { VersionControlPanel } from "@/components/version-control/version-control-panel"
import {
  ensureWorkspaceGitRepository,
  createWorkspaceDirectory,
  createWorkspaceFile,
  deleteWorkspaceEntry,
  listRuntimeConfigs,
  getWorkspaceGitCommitDiff,
  getWorkspaceGitLog,
  moveWorkspaceEntry,
  previewWorkspaceFile,
  sendAgentMessage,
  syncRuntimeConfigs,
  upsertRuntimeConfig,
  updateSessionMetadata,
  uploadWorkspaceFiles,
  writeWorkspaceTextFile,
  type RunProfile,
  type GitRemoteConfig,
  type RuntimeConfigItem,
  type UpdateSessionMetadataPatch,
  type UpdateGitRemoteConfigInput,
  type WorkspaceGitLog,
  type WorkspaceGitStatus,
} from "@/lib/api/agent-dialog-client"
import { initialSessionRuntimeState, type ChangedFile } from "@/lib/agent-events/event-reducer"
import { buildWorkspaceToolAvailability, isWorkspaceToolAvailable } from "@/lib/workspace-tool-availability"
import { isWorkspaceWebMutationProtectedPath } from "@/lib/workspace-path-policy"

type WorkspaceToolTab = "tool-hub" | "editor" | "version-control" | "agent-dialog-settings" | "workspace-preview-settings" | "terminal" | "local-intranet" | null
const AGENT_DIALOG_WORKSPACE_CONFIG_TYPE = "agent-dialog.workspace"
const WORKSPACE_FILES_CONFIG_KEY = "workspace-files"

export function ProjectWorkspacePage() {
  const { projectId = "" } = useParams()
  const [showHiddenFiles, setShowHiddenFiles] = useState(false)
  const { projectQuery, runtimeQuery, sessionQuery, filesQuery, previewQuery, changesQuery, sessionHistoryQuery } =
    useProjectWorkspaceSession(projectId, { showHiddenFiles })
  const runtimeStream = useAgentSessionStream(sessionQuery.data)
  const legacyRuntimeChangedFiles = (runtimeStream as { changedFiles?: ChangedFile[] }).changedFiles
  const runtimeState = runtimeStream.state ?? {
    ...initialSessionRuntimeState,
    changedFiles: legacyRuntimeChangedFiles ?? initialSessionRuntimeState.changedFiles,
  }
  const runtimeHistory = runtimeStream.history ?? { loadingOlder: false, hasMoreBefore: false }
  const loadOlderRuntimeHistory = runtimeStream.loadOlderTranscript ?? (() => Promise.resolve())
  const providerCatalogQuery = useAgentProviderCatalog({
    agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
    accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
  })
  const skillState = useAgentSkills({
    agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionQuery.data?.session.agentDialogSessionId,
    accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
  })
  const runProfiles = useRunProfiles({
    agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionQuery.data?.session.agentDialogSessionId,
    accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
  })
  const localIntranet = useLocalIntranet({
    agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
    agentDialogSessionId: sessionQuery.data?.session.agentDialogSessionId,
    accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
  })
  const [openedFiles, setOpenedFiles] = useState<OpenedPreviewFile[]>([])
  const [activePreviewTab, setActivePreviewTab] = useState(RUNTIME_PREVIEW_TAB)
  const [activeToolTab, setActiveToolTab] = useState<WorkspaceToolTab>(null)
  const [toolHubTabOpen, setToolHubTabOpen] = useState(false)
  const [editorTabOpen, setEditorTabOpen] = useState(false)
  const [versionControlTabOpen, setVersionControlTabOpen] = useState(false)
  const [agentDialogSettingsTabOpen, setAgentDialogSettingsTabOpen] = useState(false)
  const [workspacePreviewSettingsTabOpen, setWorkspacePreviewSettingsTabOpen] = useState(false)
  const [terminalTabOpen, setTerminalTabOpen] = useState(false)
  const [localIntranetTabOpen, setLocalIntranetTabOpen] = useState(false)
  const [gitStatus, setGitStatus] = useState<WorkspaceGitStatus | null>(null)
  const [gitLog, setGitLog] = useState<WorkspaceGitLog | null>(null)
  const [gitRemote, setGitRemote] = useState<GitRemoteConfig | null>(null)
  const [gitLoading, setGitLoading] = useState(false)
  const [gitError, setGitError] = useState<string | null>(null)
  const [gitSyncing, setGitSyncing] = useState(false)
  const [updatingHistorySessionId, setUpdatingHistorySessionId] = useState<string | undefined>()
  const [workspaceSettingsSaving, setWorkspaceSettingsSaving] = useState(false)
  const [workspaceSettingsError, setWorkspaceSettingsError] = useState<string | null>(null)
  const [workspaceSystemPrompt, setWorkspaceSystemPrompt] = useState<{ content: string | null; updatedAt: string | null }>({
    content: null,
    updatedAt: null,
  })
  const [draftAppend, setDraftAppend] = useState<string | null>(null)
  const syncedWorkspaceChangeRef = useRef<{ sessionId?: string; changeKey: string }>({ changeKey: "" })
  const workspaceOpenStartAttemptRef = useRef<Set<string>>(new Set())
  const handledAiValidationRunRef = useRef<string | undefined>(undefined)

  const sessionView = sessionQuery.data
  const project = sessionView?.project ?? projectQuery.data
  const connecting = runtimeQuery.isPending || sessionQuery.isPending || projectQuery.isLoading
  const workspaceError = runtimeQuery.error ?? sessionQuery.error
  const agentDialogSessionId = sessionView?.session.agentDialogSessionId
  const refetchWorkspaceFiles = filesQuery.refetch
  const refetchWorkspaceChanges = changesQuery.refetch
  const refetchPreview = previewQuery.refetch
  const refetchRunProfiles = runProfiles.refetch
  const providerCapabilities = providerCatalogQuery.data?.providers.find(
    (provider) => provider.id === sessionView?.session.provider,
  )?.capabilities
  const workspaceToolAvailability = useMemo(
    () => buildWorkspaceToolAvailability(skillState.skills),
    [skillState.skills],
  )
  const previewToolAvailable = isWorkspaceToolAvailable(workspaceToolAvailability, "preview")
  const runtimeChangedFilesKey = useMemo(
    () => workspaceChangeSyncKey(runtimeState.changedFiles),
    [runtimeState.changedFiles],
  )
  const runtimePreviewTargets = useMemo(
    () =>
      buildRuntimePreviewTargets({
        preview: previewQuery.data,
        index: runProfiles.index,
        runtimeState: runProfiles.runtimeState,
        agentDialogBaseUrl: sessionView?.sandbox.agentDialogPublicBaseUrl,
        previewHost: typeof window === "undefined" ? null : window.location.host,
        previewProtocol: typeof window === "undefined" ? "http:" : window.location.protocol,
      }),
    [previewQuery.data, runProfiles.index, runProfiles.runtimeState, sessionView?.sandbox.agentDialogPublicBaseUrl],
  )
  const refreshWorkspaceFacts = useCallback(async () => {
    await Promise.all([refetchWorkspaceFiles(), refetchWorkspaceChanges()])
  }, [refetchWorkspaceChanges, refetchWorkspaceFiles])
  const refreshPreviewFacts = useCallback(async () => {
    await Promise.all([refetchPreview(), refetchRunProfiles()])
  }, [refetchPreview, refetchRunProfiles])
  const canOpenWorkspaceTool = useCallback(
    (toolId: WorkspaceToolId) => isWorkspaceToolAvailable(workspaceToolAvailability, toolId),
    [workspaceToolAvailability],
  )
  const sessionMetadataMutation = useMutation({
    mutationFn: async (input: { sessionId: string; patch: UpdateSessionMetadataPatch }) => {
      if (!sessionView) {
        throw new Error("session 尚未就绪")
      }
      setUpdatingHistorySessionId(input.sessionId)
      return updateSessionMetadata({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: input.sessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        patch: input.patch,
      })
    },
    onSettled: () => {
      setUpdatingHistorySessionId(undefined)
      void sessionHistoryQuery.refetch()
    },
  })

  useEffect(() => {
    if (!sessionView) {
      return
    }

    let cancelled = false
    const request = {
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    }
    listRuntimeConfigs(request)
      .then((result) => {
        if (!cancelled) {
          setShowHiddenFiles(toWorkspaceFileSettings(result.configs).showHiddenFiles)
          setWorkspaceSystemPrompt(toWorkspaceSystemPrompt(result.configs))
          setWorkspaceSettingsError(null)
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setWorkspaceSettingsError(error instanceof Error ? error.message : "Agent Dialog 设置读取失败")
        }
      })
    return () => {
      cancelled = true
    }
  }, [sessionView])

  useEffect(() => {
    if (!agentDialogSessionId) {
      syncedWorkspaceChangeRef.current = { changeKey: "" }
      workspaceOpenStartAttemptRef.current.clear()
      handledAiValidationRunRef.current = undefined
      return
    }

    const synced = syncedWorkspaceChangeRef.current
    if (synced.sessionId !== agentDialogSessionId) {
      syncedWorkspaceChangeRef.current = { sessionId: agentDialogSessionId, changeKey: "" }
    }

    if (!runtimeChangedFilesKey || syncedWorkspaceChangeRef.current.changeKey === runtimeChangedFilesKey) {
      return
    }

    syncedWorkspaceChangeRef.current = { sessionId: agentDialogSessionId, changeKey: runtimeChangedFilesKey }
    void refreshWorkspaceFacts()
  }, [agentDialogSessionId, refreshWorkspaceFacts, runtimeChangedFilesKey])

  useEffect(() => {
    if (!agentDialogSessionId || !previewToolAvailable || !runProfiles.index) {
      return
    }

    const candidates = profilesToStartOnWorkspaceOpen(runProfiles.index.profiles, runProfiles.runtimeState)
      .filter((profile) => !workspaceOpenStartAttemptRef.current.has(`${agentDialogSessionId}:${profile.profileId}`))

    if (candidates.length === 0) {
      return
    }

    for (const profile of candidates) {
      workspaceOpenStartAttemptRef.current.add(`${agentDialogSessionId}:${profile.profileId}`)
    }

    void Promise.all(
      candidates.map((profile) =>
        runProfiles.startProfile(profile.profileId).catch((error: unknown) => {
          toast.error(error instanceof Error ? error.message : `${profile.name} 启动失败`)
        }),
      ),
    ).then(() => refreshPreviewFacts())
  }, [agentDialogSessionId, previewToolAvailable, refreshPreviewFacts, runProfiles])

  useEffect(() => {
    const runId = runtimeState.lastCompletedRunId
    if (!runId || !previewToolAvailable || handledAiValidationRunRef.current === runId || !runProfiles.index) {
      return
    }
    handledAiValidationRunRef.current = runId

    const changedPaths = runtimeState.changedFiles
      .filter((file) => file.runId === runId)
      .map((file) => file.path)
    const matchedProfiles = matchProfilesForChangedPaths(runProfiles.index.profiles, changedPaths)

    if (matchedProfiles.length === 0) {
      return
    }

    toast.info(
      `AI 修改了 ${matchedProfiles.map((profile) => profile.name).join("、")} 相关文件，建议验证预览。`,
      {
        action: {
          label: "验证",
          onClick: () => {
            void Promise.all(
              matchedProfiles.map((profile) =>
                runProfiles.startProfile(profile.profileId).catch((error: unknown) => {
                  toast.error(error instanceof Error ? error.message : `${profile.name} 验证启动失败`)
                }),
              ),
            ).then(() => refreshPreviewFacts())
          },
        },
      },
    )
  }, [previewToolAvailable, refreshPreviewFacts, runProfiles, runtimeState.changedFiles, runtimeState.lastCompletedRunId])

  function onFileOpen(file: OpenedWorkspaceFile) {
    setOpenedFiles((previous) => {
      const index = previous.findIndex((item) => item.path === file.path)
      if (index < 0) {
        return [...previous, file]
      }
      return previous.map((item, current) => (current === index ? { ...item, ...file } : item))
    })
    setEditorTabOpen(false)
    setActiveToolTab(null)
    setActivePreviewTab(fileTabId(file.path))
  }

  function onCloseFile(path: string) {
    setOpenedFiles((previous) => previous.filter((item) => item.path !== path))
    setActivePreviewTab((previous) => (previous === fileTabId(path) ? RUNTIME_PREVIEW_TAB : previous))
  }

  async function saveWorkspaceFile(path: string, content: string) {
    if (!sessionView) {
      throw new Error("session 尚未就绪")
    }
    if (isWorkspaceWebMutationProtectedPath(path)) {
      throw new Error(".agent-state 和 .skills 由运行时维护，不能通过 Web 修改")
    }
    const request = {
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      showHiddenFiles,
    }
    await writeWorkspaceTextFile({ ...request, path, content })
    const preview = await previewWorkspaceFile({ ...request, path })
    setOpenedFiles((previous) =>
      previous.map((file) => (file.path === path ? { ...file, status: "ready", preview } : file)),
    )
    await refreshWorkspaceFacts()
  }

  function workspaceMutationRequest() {
    if (!sessionView) {
      throw new Error("session 尚未就绪")
    }
    return {
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      showHiddenFiles,
    }
  }

  async function createWorkspaceFileFromPanel(directoryPath: string, name: string) {
    try {
      await createWorkspaceFile({ ...workspaceMutationRequest(), path: joinWorkspacePath(directoryPath, name), content: "" })
      await refreshWorkspaceFacts()
      toast.success("文件已创建")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "文件创建失败")
    }
  }

  async function createWorkspaceDirectoryFromPanel(directoryPath: string, name: string) {
    try {
      await createWorkspaceDirectory({ ...workspaceMutationRequest(), path: joinWorkspacePath(directoryPath, name) })
      await refreshWorkspaceFacts()
      toast.success("文件夹已创建")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "文件夹创建失败")
    }
  }

  async function uploadWorkspaceFilesFromPanel(directoryPath: string, files: File[]) {
    try {
      await uploadWorkspaceFiles({ ...workspaceMutationRequest(), directoryPath, files })
      await refreshWorkspaceFacts()
      toast.success("文件已上传")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "文件上传失败")
    }
  }

  async function renameWorkspaceEntryFromPanel(path: string, type: "file" | "directory", nextName: string) {
    const currentName = path.split("/").at(-1) ?? path
    if (!nextName || nextName === currentName) {
      return
    }
    const toPath = joinWorkspacePath(getParentWorkspacePath(path), nextName)
    try {
      await moveWorkspaceEntry({ ...workspaceMutationRequest(), fromPath: path, toPath })
      setOpenedFiles((previous) =>
        previous.map((file) =>
          file.path === path || (type === "directory" && file.path.startsWith(`${path}/`))
            ? { ...file, path: file.path === path ? toPath : `${toPath}/${file.path.slice(path.length + 1)}` }
            : file,
        ),
      )
      setActivePreviewTab((previous) => {
        if (previous === fileTabId(path)) {
          return fileTabId(toPath)
        }
        return previous
      })
      await refreshWorkspaceFacts()
      toast.success("重命名完成")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "重命名失败")
    }
  }

  async function deleteWorkspaceEntryFromPanel(path: string, type: "file" | "directory") {
    try {
      await deleteWorkspaceEntry({ ...workspaceMutationRequest(), path, recursive: type === "directory" })
      setOpenedFiles((previous) => previous.filter((file) => file.path !== path && !file.path.startsWith(`${path}/`)))
      setActivePreviewTab((previous) => (previous === fileTabId(path) ? RUNTIME_PREVIEW_TAB : previous))
      await refreshWorkspaceFacts()
      toast.success("删除完成")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败")
    }
  }

  async function copyWorkspacePath(path: string) {
    await navigator.clipboard?.writeText(path)
    toast.success("路径已复制")
  }

  function referenceWorkspacePath(path: string, type: "file" | "directory") {
    setDraftAppend(type === "directory" ? `引用目录：${path}` : `引用文件：${path}`)
  }

  function openTool(toolId: WorkspaceToolId) {
    if (!canOpenWorkspaceTool(toolId)) {
      return
    }
    if (toolId === "version-control") {
      setEditorTabOpen(false)
      setVersionControlTabOpen(true)
      setActiveToolTab("version-control")
      return
    }
    if (toolId === "agent-dialog-settings") {
      setEditorTabOpen(false)
      setAgentDialogSettingsTabOpen(true)
      setActiveToolTab("agent-dialog-settings")
      return
    }
    if (toolId === "terminal") {
      setEditorTabOpen(false)
      setTerminalTabOpen(true)
      setActiveToolTab("terminal")
      return
    }
    if (toolId === "local-intranet") {
      setEditorTabOpen(false)
      setLocalIntranetTabOpen(true)
      setActiveToolTab("local-intranet")
      return
    }
    if (toolId === "preview") {
      setEditorTabOpen(false)
      setWorkspacePreviewSettingsTabOpen(true)
      setActiveToolTab("workspace-preview-settings")
      return
    }
    if (toolId === "editor") {
      setEditorTabOpen(true)
      setActiveToolTab("editor")
      return
    }
    setActiveToolTab(null)
  }

  function openNewToolTab() {
    setEditorTabOpen(false)
    setToolHubTabOpen(true)
    setActiveToolTab("tool-hub")
  }

  function closeToolHubTab() {
    setToolHubTabOpen(false)
    setActiveToolTab((previous) => (previous === "tool-hub" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeEditorTab() {
    setEditorTabOpen(false)
    setActiveToolTab((previous) => (previous === "editor" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeVersionControlTab() {
    setVersionControlTabOpen(false)
    setActiveToolTab((previous) => (previous === "version-control" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeAgentDialogSettingsTab() {
    setAgentDialogSettingsTabOpen(false)
    setActiveToolTab((previous) => (previous === "agent-dialog-settings" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeWorkspacePreviewSettingsTab() {
    setWorkspacePreviewSettingsTabOpen(false)
    setActiveToolTab((previous) => (previous === "workspace-preview-settings" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeTerminalTab() {
    setTerminalTabOpen(false)
    setActiveToolTab((previous) => (previous === "terminal" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeLocalIntranetTab() {
    setLocalIntranetTabOpen(false)
    setActiveToolTab((previous) => (previous === "local-intranet" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function changePreviewTab(tabId: string) {
    if (tabId === WORKSPACE_TOOL_HUB_TAB) {
      setEditorTabOpen(false)
      setToolHubTabOpen(true)
      setActiveToolTab("tool-hub")
      return
    }
    if (tabId === EDITOR_TAB) {
      setEditorTabOpen(true)
      setActiveToolTab("editor")
      return
    }
    if (tabId === VERSION_CONTROL_TAB) {
      if (!canOpenWorkspaceTool("version-control")) {
        return
      }
      setEditorTabOpen(false)
      setVersionControlTabOpen(true)
      setActiveToolTab("version-control")
      return
    }
    if (tabId === AGENT_DIALOG_SETTINGS_TAB) {
      setEditorTabOpen(false)
      setAgentDialogSettingsTabOpen(true)
      setActiveToolTab("agent-dialog-settings")
      return
    }
    if (tabId === TERMINAL_TAB) {
      setEditorTabOpen(false)
      setTerminalTabOpen(true)
      setActiveToolTab("terminal")
      return
    }
    if (tabId === LOCAL_INTRANET_TAB) {
      if (!canOpenWorkspaceTool("local-intranet")) {
        return
      }
      setEditorTabOpen(false)
      setLocalIntranetTabOpen(true)
      setActiveToolTab("local-intranet")
      return
    }
    if (tabId === WORKSPACE_PREVIEW_SETTINGS_TAB) {
      if (!canOpenWorkspaceTool("preview")) {
        return
      }
      setEditorTabOpen(false)
      setWorkspacePreviewSettingsTabOpen(true)
      setActiveToolTab("workspace-preview-settings")
      return
    }
    setEditorTabOpen(false)
    setActiveToolTab(null)
    setActivePreviewTab(tabId)
  }

  const loadVersionControl = useCallback(async () => {
    if (!sessionView || !canOpenWorkspaceTool("version-control")) {
      return
    }
    setGitLoading(true)
    setGitError(null)
    try {
      const request = {
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      }
      const [status, log, remote] = await Promise.all([
        ensureWorkspaceGitRepository(request),
        getWorkspaceGitLog({ ...request, limit: 20 }),
        listRuntimeConfigs(request).then((result) => toGitRemoteConfig(result.configs)),
      ])
      setGitStatus(status)
      setGitLog(log)
      setGitRemote(remote)
    } catch (error) {
      setGitError(error instanceof Error ? error.message : "版本控制信息读取失败")
    } finally {
      setGitLoading(false)
    }
  }, [canOpenWorkspaceTool, sessionView])

  async function loadGitCommitDiff(hash: string) {
    if (!sessionView) {
      throw new Error("session 尚未就绪")
    }
    return getWorkspaceGitCommitDiff({
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      hash,
    })
  }

  async function saveGitRemote(input: UpdateGitRemoteConfigInput) {
    if (!sessionView) {
      throw new Error("session 尚未就绪")
    }
    const remoteName = input.remoteName || "origin"
    const request = {
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    }
    await upsertRuntimeConfig({
      ...request,
      configType: "git.remote",
      configData: {
        configKey: remoteName,
        remoteName,
        remoteUrl: input.remoteUrl,
      },
    })
    await upsertRuntimeConfig({
      ...request,
      configType: "git.credential",
      configData: {
        configKey: remoteName,
        credentialType: input.credentialType,
        username: input.username,
        secret: input.credentialSecret,
        secretHint: input.credentialSecret ? maskSecret(input.credentialSecret) : gitRemote?.secretHint,
      },
    })
    setGitRemote({
      remoteUrl: input.remoteUrl || null,
      remoteName,
      credentialType: input.credentialType,
      credentialConfigured: input.credentialType !== "none" && Boolean(input.remoteUrl) && Boolean(input.credentialSecret || gitRemote?.credentialConfigured),
      usernameHint: input.username ? maskUsername(input.username) : gitRemote?.usernameHint ?? null,
      secretHint: input.credentialType === "none" ? null : input.credentialSecret ? maskSecret(input.credentialSecret) : gitRemote?.secretHint ?? null,
      configuredAt: new Date().toISOString(),
    })
  }

  async function syncGitRemote() {
    if (!sessionView) {
      throw new Error("session 尚未就绪")
    }
    const remoteName = gitRemote?.remoteName ?? "origin"
    setGitSyncing(true)
    try {
      await syncRuntimeConfigs({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        configs: [
          { configType: "git.remote", configKey: remoteName },
          { configType: "git.credential", configKey: remoteName },
        ],
      })
      await loadVersionControl()
    } finally {
      setGitSyncing(false)
    }
  }

  async function updateShowHiddenFiles(next: boolean) {
    if (!sessionView) {
      setShowHiddenFiles(next)
      return
    }
    const previous = showHiddenFiles
    setShowHiddenFiles(next)
    setWorkspaceSettingsSaving(true)
    setWorkspaceSettingsError(null)
    const request = {
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
    }
    try {
      await upsertRuntimeConfig({
        ...request,
        configType: AGENT_DIALOG_WORKSPACE_CONFIG_TYPE,
        restorePolicy: "inject_on_sandbox_create",
        configData: {
          configKey: WORKSPACE_FILES_CONFIG_KEY,
          showHiddenFiles: next,
        },
      })
      await syncRuntimeConfigs({
        ...request,
        configs: [{ configType: AGENT_DIALOG_WORKSPACE_CONFIG_TYPE, configKey: WORKSPACE_FILES_CONFIG_KEY }],
      })
    } catch (error) {
      setShowHiddenFiles(previous)
      setWorkspaceSettingsError(error instanceof Error ? error.message : "Agent Dialog 设置保存失败")
    } finally {
      setWorkspaceSettingsSaving(false)
    }
  }

  async function saveRunProfile(profile: RunProfile) {
    const current = runProfiles.index ?? {
      schemaVersion: 1 as const,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: new Date().toISOString(),
      profiles: [],
    }
    await runProfiles.saveProfiles({
      ...current,
      updatedAt: new Date().toISOString(),
      profiles: [
        ...current.profiles.filter((item) => item.profileId !== profile.profileId),
        profile,
      ],
    })
  }

  async function askWorkspacePreviewAi(action: "analyze" | "diagnose", profileId?: string) {
    if (!sessionView) {
      return
    }
    await sendAgentMessage({
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      message: {
        input: {
          text:
            action === "analyze"
              ? "使用 vibe-work-workspace-preview 分析当前项目，生成或更新 .agent-state/run-profiles/index.json，并在当前对话中展示验证步骤。"
              : `使用 vibe-work-workspace-preview 诊断 Run Profile ${profileId ?? ""} 的运行状态、日志和启动命令，必要时提出可验证的修复方案。`,
        },
        client: {
          browserClientId: "vibe-work-workspace-preview-settings",
        },
      },
    })
  }

  const runtimePreviewActiveTab =
    activeToolTab === "tool-hub"
      ? WORKSPACE_TOOL_HUB_TAB
      : activeToolTab === "editor"
        ? EDITOR_TAB
        : activeToolTab === "version-control"
          ? VERSION_CONTROL_TAB
          : activeToolTab === "agent-dialog-settings"
            ? AGENT_DIALOG_SETTINGS_TAB
            : activeToolTab === "workspace-preview-settings"
              ? WORKSPACE_PREVIEW_SETTINGS_TAB
              : activeToolTab === "terminal"
                ? TERMINAL_TAB
                : activeToolTab === "local-intranet"
                  ? LOCAL_INTRANET_TAB
                  : activePreviewTab

  return (
    <main className="flex h-svh min-h-[720px] flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="ghost" size="icon" aria-label="返回项目列表">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted">
            <Bot className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{project?.name ?? "项目工作台"}</div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{project?.provider ?? "provider"}</span>
              <span>{sessionView?.session.runnerMode ?? projectQuery.data?.runnerMode ?? "runner"}</span>
            </div>
          </div>
        </div>
      </header>

      {runtimeQuery.isError || sessionQuery.isError ? (
        <Alert variant="destructive" className="m-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>运行环境创建失败</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>{workspaceError?.message}</span>
            <Button
              variant="secondary"
              className="w-fit"
              onClick={() => {
                void runtimeQuery.refetch()
                void sessionQuery.refetch()
              }}
            >
              <RotateCcw data-icon="inline-start" />
              重试连接
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {connecting ? (
        <div className="flex items-center gap-2 border-b bg-muted px-4 py-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          正在进入项目工作台，control-plane 会创建或恢复 sandbox，Web 随后连接 agent-dialog。
        </div>
      ) : null}

      <TerminalSessionProvider sessionView={sessionView}>
      <section className="hidden min-h-0 flex-1 lg:block">
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel defaultSize={30} minSize={24}>
            <div className="flex h-full min-h-0 min-w-0 flex-col">
              <SessionHistoryPanel
                sessions={sessionHistoryQuery.data?.sessions ?? []}
                currentSessionId={sessionView?.session.agentDialogSessionId}
                updatingSessionId={updatingHistorySessionId}
                onRename={(sessionId, title) => sessionMetadataMutation.mutate({ sessionId, patch: { title } })}
                onToggleStar={(sessionId, starred) =>
                  sessionMetadataMutation.mutate({ sessionId, patch: { starred } })
                }
                onArchive={(sessionId) => sessionMetadataMutation.mutate({ sessionId, patch: { archived: true } })}
              />
              <div className="min-h-0 min-w-0 flex-1">
                <AgentDialogPanel
                  sessionView={sessionView}
                  runtimeState={runtimeState}
                  connecting={connecting}
                  providerCapabilities={providerCapabilities}
                  externalDraftAppend={draftAppend}
                  onExternalDraftAppendConsumed={() => setDraftAppend(null)}
                  historyLoadingOlder={runtimeHistory.loadingOlder}
                  historyHasMoreBefore={runtimeHistory.hasMoreBefore}
                  onLoadOlderHistory={loadOlderRuntimeHistory}
                />
              </div>
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={20} minSize={16}>
            <WorkspaceFilesPanel
              files={filesQuery.data}
              agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
              agentDialogSessionId={sessionView?.session.agentDialogSessionId}
              runtimeAccessToken={sessionView?.runtimeAccess.accessToken ?? undefined}
              showHiddenFiles={showHiddenFiles}
              loading={filesQuery.isFetching}
              onRefresh={() => void refreshWorkspaceFacts()}
              onFileOpen={onFileOpen}
              onCreateFile={createWorkspaceFileFromPanel}
              onCreateDirectory={createWorkspaceDirectoryFromPanel}
              onUploadFiles={uploadWorkspaceFilesFromPanel}
              onRenameEntry={renameWorkspaceEntryFromPanel}
              onDeleteEntry={deleteWorkspaceEntryFromPanel}
              onCopyPath={(path) => void copyWorkspacePath(path)}
              onReferencePath={referenceWorkspacePath}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={50} minSize={30}>
              <RuntimePreviewPanel
                preview={previewQuery.data}
                previewTargets={runtimePreviewTargets.targets}
                loading={previewQuery.isFetching}
                onRefresh={() => void refreshPreviewFacts()}
                openedFiles={openedFiles}
                activeTab={runtimePreviewActiveTab}
                onTabChange={changePreviewTab}
                onCloseFile={onCloseFile}
                onSaveFile={saveWorkspaceFile}
                onOpenNewTab={openNewToolTab}
                toolHubOpen={toolHubTabOpen}
                onCloseToolHub={closeToolHubTab}
                toolHub={
                  <WorkspaceToolHub
                    onOpenTool={openTool}
                    toolAvailability={workspaceToolAvailability}
                  />
                }
                editorOpen={editorTabOpen}
                onCloseEditor={closeEditorTab}
                versionControlOpen={versionControlTabOpen}
                onCloseVersionControl={closeVersionControlTab}
                agentDialogSettingsOpen={agentDialogSettingsTabOpen}
                onCloseAgentDialogSettings={closeAgentDialogSettingsTab}
                agentDialogSettings={
                  <AgentDialogSettingsPanel
                    showHiddenFiles={showHiddenFiles}
                    workspaceSystemPromptContent={workspaceSystemPrompt.content}
                    workspaceSystemPromptUpdatedAt={workspaceSystemPrompt.updatedAt}
                    settingsSaving={workspaceSettingsSaving}
                    settingsError={workspaceSettingsError}
                    onShowHiddenFilesChange={(next) => void updateShowHiddenFiles(next)}
                  />
                }
                workspacePreviewSettingsOpen={workspacePreviewSettingsTabOpen}
                onCloseWorkspacePreviewSettings={closeWorkspacePreviewSettingsTab}
                workspacePreviewSettings={
                  <WorkspacePreviewSettingsPanel
                    index={runProfiles.index}
                    runtimeState={runProfiles.runtimeState}
                    agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
                    previewHost={typeof window === "undefined" ? null : window.location.host}
                    previewProtocol={typeof window === "undefined" ? "http:" : window.location.protocol}
                    loading={runProfiles.isFetching}
                    saving={runProfiles.isSaving}
                    starting={runProfiles.isStarting}
                    stopping={runProfiles.isStopping}
                    error={runProfiles.error instanceof Error ? runProfiles.error.message : null}
                    onRefresh={() => void runProfiles.refetch()}
                    onSaveProfile={(profile) =>
                      void saveRunProfile(profile).catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Run Profile 保存失败"),
                      )
                    }
                    onStartProfile={(profileId) =>
                      void runProfiles.startProfile(profileId).catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Run Profile 启动失败"),
                      )
                    }
                    onStopProfile={(profileId) =>
                      void runProfiles.stopProfile(profileId).catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Run Profile 停止失败"),
                      )
                    }
                    onAskAiAnalyze={() => void askWorkspacePreviewAi("analyze")}
                    onAskAiDiagnose={(profileId) => void askWorkspacePreviewAi("diagnose", profileId)}
                  />
                }
                terminalOpen={terminalTabOpen}
                onCloseTerminalTab={closeTerminalTab}
                terminal={<TerminalPanel variant="expanded" />}
                bottomTerminal={<TerminalPanel variant="compact" />}
                localIntranetOpen={localIntranetTabOpen}
                onCloseLocalIntranet={closeLocalIntranetTab}
                localIntranet={
                  <LocalIntranetPanel
                    status={localIntranet.state?.status}
                    webSocketPath={localIntranet.state?.webSocketPath}
                    agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
                    connectorName={localIntranet.state?.connectorName}
                    leaseExpiresAt={localIntranet.state?.leaseExpiresAt}
                    allowlist={localIntranet.state?.allowlist}
                    requests={localIntranet.state?.requests}
                    guide={localIntranet.state?.guide}
                    cliDownloads={localIntranet.state?.cliDownloads}
                    loading={localIntranet.isFetching}
                    savingAllowlist={localIntranet.isSavingAllowlist}
                    error={localIntranet.error instanceof Error ? localIntranet.error.message : null}
                    onCreateLease={() =>
                      void localIntranet.createLease().catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "连接命令创建失败"),
                      )
                    }
                    onRevokeLease={() =>
                      void localIntranet.revokeLease().catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Lease 撤销失败"),
                      )
                    }
                    onSaveAllowlist={(allowlist) =>
                      void localIntranet.saveAllowlist(allowlist)
                        .then(() => toast.success("Allowlist 已保存"))
                        .catch((error: unknown) =>
                          toast.error(error instanceof Error ? error.message : "Allowlist 保存失败"),
                        )
                    }
                    onAskAiConfigure={() =>
                      setDraftAppend("请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 vibe-work CLI 验证连通性。")
                    }
                  />
                }
                versionControl={
                  <VersionControlPanel
                    projectId={projectId}
                    gitStatus={gitStatus}
                    gitLog={gitLog}
                    gitRemote={gitRemote}
                    loading={gitLoading}
                    syncing={gitSyncing}
                    error={gitError}
                    loadStatus={loadVersionControl}
                    loadCommitDiff={loadGitCommitDiff}
                    saveRemote={saveGitRemote}
                    syncRemote={syncGitRemote}
                  />
                }
              />
          </ResizablePanel>
        </ResizablePanelGroup>
      </section>

      <section className="min-h-0 flex-1 lg:hidden">
        <Tabs defaultValue="dialog" className="flex h-full flex-col">
          <TabsList className="mx-3 mt-3 grid grid-cols-3">
            <TabsTrigger value="dialog">对话</TabsTrigger>
            <TabsTrigger value="files">文件</TabsTrigger>
            <TabsTrigger value="preview">预览</TabsTrigger>
          </TabsList>
          <Separator className="mt-3" />
          <TabsContent value="dialog" className="min-h-0 flex-1">
            <div className="flex h-full min-h-0 flex-col">
              <SessionHistoryPanel
                sessions={sessionHistoryQuery.data?.sessions ?? []}
                currentSessionId={sessionView?.session.agentDialogSessionId}
                updatingSessionId={updatingHistorySessionId}
                onRename={(sessionId, title) => sessionMetadataMutation.mutate({ sessionId, patch: { title } })}
                onToggleStar={(sessionId, starred) =>
                  sessionMetadataMutation.mutate({ sessionId, patch: { starred } })
                }
                onArchive={(sessionId) => sessionMetadataMutation.mutate({ sessionId, patch: { archived: true } })}
              />
              <div className="min-h-0 flex-1">
                <AgentDialogPanel
                  sessionView={sessionView}
                  runtimeState={runtimeState}
                  connecting={connecting}
                  providerCapabilities={providerCapabilities}
                  externalDraftAppend={draftAppend}
                  onExternalDraftAppendConsumed={() => setDraftAppend(null)}
                  historyLoadingOlder={runtimeHistory.loadingOlder}
                  historyHasMoreBefore={runtimeHistory.hasMoreBefore}
                  onLoadOlderHistory={loadOlderRuntimeHistory}
                />
              </div>
            </div>
          </TabsContent>
          <TabsContent value="files" className="min-h-0 flex-1">
            <WorkspaceFilesPanel
              files={filesQuery.data}
              agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
              agentDialogSessionId={sessionView?.session.agentDialogSessionId}
              runtimeAccessToken={sessionView?.runtimeAccess.accessToken ?? undefined}
              showHiddenFiles={showHiddenFiles}
              loading={filesQuery.isFetching}
              onRefresh={() => void refreshWorkspaceFacts()}
              onFileOpen={onFileOpen}
              onCreateFile={createWorkspaceFileFromPanel}
              onCreateDirectory={createWorkspaceDirectoryFromPanel}
              onUploadFiles={uploadWorkspaceFilesFromPanel}
              onRenameEntry={renameWorkspaceEntryFromPanel}
              onDeleteEntry={deleteWorkspaceEntryFromPanel}
              onCopyPath={(path) => void copyWorkspacePath(path)}
              onReferencePath={referenceWorkspacePath}
            />
          </TabsContent>
          <TabsContent value="preview" className="min-h-0 flex-1">
            <RuntimePreviewPanel
              preview={previewQuery.data}
              previewTargets={runtimePreviewTargets.targets}
              loading={previewQuery.isFetching}
              onRefresh={() => void refreshPreviewFacts()}
              openedFiles={openedFiles}
              activeTab={runtimePreviewActiveTab}
              onTabChange={changePreviewTab}
              onCloseFile={onCloseFile}
              onSaveFile={saveWorkspaceFile}
              onOpenNewTab={openNewToolTab}
              toolHubOpen={toolHubTabOpen}
              onCloseToolHub={closeToolHubTab}
              toolHub={
                <WorkspaceToolHub
                  onOpenTool={openTool}
                  toolAvailability={workspaceToolAvailability}
                />
              }
              editorOpen={editorTabOpen}
              onCloseEditor={closeEditorTab}
              versionControlOpen={versionControlTabOpen}
              onCloseVersionControl={closeVersionControlTab}
              agentDialogSettingsOpen={agentDialogSettingsTabOpen}
              onCloseAgentDialogSettings={closeAgentDialogSettingsTab}
              agentDialogSettings={
                <AgentDialogSettingsPanel
                  showHiddenFiles={showHiddenFiles}
                  workspaceSystemPromptContent={workspaceSystemPrompt.content}
                  workspaceSystemPromptUpdatedAt={workspaceSystemPrompt.updatedAt}
                  settingsSaving={workspaceSettingsSaving}
                  settingsError={workspaceSettingsError}
                  onShowHiddenFilesChange={(next) => void updateShowHiddenFiles(next)}
                />
              }
              workspacePreviewSettingsOpen={workspacePreviewSettingsTabOpen}
              onCloseWorkspacePreviewSettings={closeWorkspacePreviewSettingsTab}
              workspacePreviewSettings={
                <WorkspacePreviewSettingsPanel
                  index={runProfiles.index}
                  runtimeState={runProfiles.runtimeState}
                  agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
                  previewHost={typeof window === "undefined" ? null : window.location.host}
                  previewProtocol={typeof window === "undefined" ? "http:" : window.location.protocol}
                  loading={runProfiles.isFetching}
                  saving={runProfiles.isSaving}
                  starting={runProfiles.isStarting}
                  stopping={runProfiles.isStopping}
                  error={runProfiles.error instanceof Error ? runProfiles.error.message : null}
                  onRefresh={() => void runProfiles.refetch()}
                  onSaveProfile={(profile) =>
                    void saveRunProfile(profile).catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Run Profile 保存失败"),
                    )
                  }
                  onStartProfile={(profileId) =>
                    void runProfiles.startProfile(profileId).catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Run Profile 启动失败"),
                    )
                  }
                  onStopProfile={(profileId) =>
                    void runProfiles.stopProfile(profileId).catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Run Profile 停止失败"),
                    )
                  }
                  onAskAiAnalyze={() => void askWorkspacePreviewAi("analyze")}
                  onAskAiDiagnose={(profileId) => void askWorkspacePreviewAi("diagnose", profileId)}
                />
              }
              terminalOpen={terminalTabOpen}
              onCloseTerminalTab={closeTerminalTab}
              localIntranetOpen={localIntranetTabOpen}
              onCloseLocalIntranet={closeLocalIntranetTab}
              localIntranet={
                <LocalIntranetPanel
                  status={localIntranet.state?.status}
                  webSocketPath={localIntranet.state?.webSocketPath}
                  agentDialogBaseUrl={sessionView?.sandbox.agentDialogPublicBaseUrl}
                  connectorName={localIntranet.state?.connectorName}
                  leaseExpiresAt={localIntranet.state?.leaseExpiresAt}
                  allowlist={localIntranet.state?.allowlist}
                  requests={localIntranet.state?.requests}
                  guide={localIntranet.state?.guide}
                  cliDownloads={localIntranet.state?.cliDownloads}
                  loading={localIntranet.isFetching}
                  savingAllowlist={localIntranet.isSavingAllowlist}
                  error={localIntranet.error instanceof Error ? localIntranet.error.message : null}
                  onCreateLease={() =>
                    void localIntranet.createLease().catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "连接命令创建失败"),
                    )
                  }
                  onRevokeLease={() =>
                    void localIntranet.revokeLease().catch((error: unknown) =>
                      toast.error(error instanceof Error ? error.message : "Lease 撤销失败"),
                    )
                  }
                  onSaveAllowlist={(allowlist) =>
                    void localIntranet.saveAllowlist(allowlist)
                      .then(() => toast.success("Allowlist 已保存"))
                      .catch((error: unknown) =>
                        toast.error(error instanceof Error ? error.message : "Allowlist 保存失败"),
                      )
                  }
                  onAskAiConfigure={() =>
                    setDraftAppend("请使用 $vibe-work-local-intranet 帮我配置当前项目需要访问的内网 API allowlist，并引导我启动 vibe-work CLI 验证连通性。")
                  }
                />
              }
              versionControl={
                <VersionControlPanel
                  projectId={projectId}
                  gitStatus={gitStatus}
                  gitLog={gitLog}
                  gitRemote={gitRemote}
                  loading={gitLoading}
                  syncing={gitSyncing}
                  error={gitError}
                  loadStatus={loadVersionControl}
                  loadCommitDiff={loadGitCommitDiff}
                  saveRemote={saveGitRemote}
                  syncRemote={syncGitRemote}
                />
              }
            />
          </TabsContent>
        </Tabs>
      </section>
      </TerminalSessionProvider>
    </main>
  )
}

function workspaceChangeSyncKey(changedFiles: ChangedFile[]) {
  return changedFiles
    .map((file) =>
      [
        file.path,
        file.changeType,
        file.source ?? "",
        file.gitStatus ?? "",
        file.modifiedAt ?? "",
        file.lastSeenAt ?? "",
        file.sizeBytes ?? "",
      ].join(":"),
    )
    .sort()
    .join("\n")
}

function toWorkspaceFileSettings(configs: RuntimeConfigItem[]): { showHiddenFiles: boolean } {
  const config = configs.find(
    (item) =>
      item.configType === AGENT_DIALOG_WORKSPACE_CONFIG_TYPE &&
      item.configData.configKey === WORKSPACE_FILES_CONFIG_KEY,
  )
  return {
    showHiddenFiles: config?.configData.showHiddenFiles === true,
  }
}

function toWorkspaceSystemPrompt(configs: RuntimeConfigItem[]): { content: string | null; updatedAt: string | null } {
  const config = configs.find(
    (item) => item.configType === "agent.system_prompt" && item.configData.configKey === "workspace-system-prompt",
  )
  return {
    content: toStringValue(config?.configData.content) ?? null,
    updatedAt: toStringValue(config?.updatedAt) ?? toStringValue(config?.configData.updatedAt) ?? null,
  }
}

function toGitRemoteConfig(configs: RuntimeConfigItem[]): GitRemoteConfig {
  const remoteConfig = configs.find((item) => item.configType === "git.remote")
  const remoteName = toStringValue(remoteConfig?.configData.remoteName) ?? remoteConfig?.configData.configKey ?? "origin"
  const credentialConfig =
    configs.find((item) => item.configType === "git.credential" && item.configData.configKey === remoteName) ??
    configs.find((item) => item.configType === "git.credential")
  const credentialType = toStringValue(credentialConfig?.configData.credentialType) ?? "none"
  return {
    remoteUrl: toStringValue(remoteConfig?.configData.remoteUrl) ?? null,
    remoteName,
    credentialType,
    credentialConfigured: Boolean(
      toStringValue(credentialConfig?.configData.secret) ?? toStringValue(credentialConfig?.configData.secretHint),
    ),
    usernameHint: toStringValue(credentialConfig?.configData.usernameHint) ?? maskUsername(toStringValue(credentialConfig?.configData.username)),
    secretHint: toStringValue(credentialConfig?.configData.secretHint) ?? maskSecret(toStringValue(credentialConfig?.configData.secret)),
    configuredAt: toStringValue(remoteConfig?.updatedAt) ?? null,
  }
}

function toStringValue(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function joinWorkspacePath(directoryPath: string | undefined, name: string): string {
  const cleanDirectory = (directoryPath ?? "").replace(/^\/+|\/+$/g, "")
  const cleanName = name.replace(/^\/+|\/+$/g, "")
  return cleanDirectory ? `${cleanDirectory}/${cleanName}` : cleanName
}

function getParentWorkspacePath(path: string): string {
  const index = path.lastIndexOf("/")
  return index > 0 ? path.slice(0, index) : ""
}

function maskUsername(value: string | undefined): string | null {
  if (!value) {
    return null
  }
  if (value.length <= 3) {
    return "***"
  }
  return `${value.slice(0, 2)}***${value.slice(-1)}`
}

function maskSecret(value: string | undefined): string | null {
  if (!value) {
    return null
  }
  if (value.length <= 4) {
    return "****"
  }
  return `****${value.slice(-4)}`
}

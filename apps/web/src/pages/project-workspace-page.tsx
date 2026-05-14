import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation } from "@tanstack/react-query"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Bot, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { AgentDialogPanel } from "@/components/chat/agent-dialog-panel"
import { SessionHistoryPanel } from "@/components/chat/session-history-panel"
import { type OpenedWorkspaceFile, WorkspaceFilesPanel } from "@/components/files/workspace-files-panel"
import { RuntimePreviewPanel } from "@/components/preview/runtime-preview-panel"
import { fileTabId, RUNTIME_PREVIEW_TAB, TERMINAL_TAB, VERSION_CONTROL_TAB, WORKSPACE_TOOL_HUB_TAB } from "@/components/preview/runtime-preview-tabs"
import type { OpenedPreviewFile } from "@/components/preview/runtime-preview-panel"
import { TerminalPanel } from "@/components/terminal/terminal-panel"
import { TerminalSessionProvider } from "@/components/terminal/terminal-session-provider"
import { type WorkspaceToolId, WorkspaceToolHub } from "@/components/tools/workspace-tool-hub"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAgentSessionStream } from "@/hooks/use-agent-session-stream"
import { useAgentProviderCatalog } from "@/hooks/use-agent-provider-catalog"
import { useProjectWorkspaceSession } from "@/hooks/use-project-workspace-session"
import { VersionControlPanel } from "@/components/version-control/version-control-panel"
import {
  ensureWorkspaceGitRepository,
  getWorkspaceGitCommitDiff,
  getWorkspaceGitLog,
  updateSessionMetadata,
  type UpdateSessionMetadataPatch,
  type WorkspaceGitLog,
  type WorkspaceGitStatus,
} from "@/lib/api/agent-dialog-client"
import {
  getProjectGitRemote,
  updateProjectGitRemote,
  type GitRemoteConfig,
  type UpdateGitRemoteConfigInput,
} from "@/lib/api/control-plane-client"
import type { ChangedFile } from "@/lib/agent-events/event-reducer"

type WorkspaceToolTab = "tool-hub" | "version-control" | "terminal" | null

export function ProjectWorkspacePage() {
  const { projectId = "" } = useParams()
  const { projectQuery, runtimeQuery, sessionQuery, filesQuery, previewQuery, changesQuery, sessionHistoryQuery } =
    useProjectWorkspaceSession(projectId)
  const runtimeState = useAgentSessionStream(sessionQuery.data)
  const providerCatalogQuery = useAgentProviderCatalog({
    agentDialogBaseUrl: sessionQuery.data?.sandbox.agentDialogPublicBaseUrl,
    accessToken: sessionQuery.data?.runtimeAccess.accessToken ?? undefined,
  })
  const [openedFiles, setOpenedFiles] = useState<OpenedPreviewFile[]>([])
  const [activePreviewTab, setActivePreviewTab] = useState(RUNTIME_PREVIEW_TAB)
  const [activeToolTab, setActiveToolTab] = useState<WorkspaceToolTab>(null)
  const [toolHubTabOpen, setToolHubTabOpen] = useState(false)
  const [versionControlTabOpen, setVersionControlTabOpen] = useState(false)
  const [terminalTabOpen, setTerminalTabOpen] = useState(false)
  const [gitStatus, setGitStatus] = useState<WorkspaceGitStatus | null>(null)
  const [gitLog, setGitLog] = useState<WorkspaceGitLog | null>(null)
  const [gitRemote, setGitRemote] = useState<GitRemoteConfig | null>(null)
  const [gitLoading, setGitLoading] = useState(false)
  const [gitError, setGitError] = useState<string | null>(null)
  const [updatingHistorySessionId, setUpdatingHistorySessionId] = useState<string | undefined>()
  const syncedWorkspaceChangeRef = useRef<{ sessionId?: string; changeKey: string }>({ changeKey: "" })

  const sessionView = sessionQuery.data
  const project = sessionView?.project ?? projectQuery.data
  const connecting = runtimeQuery.isPending || sessionQuery.isPending || projectQuery.isLoading
  const workspaceError = runtimeQuery.error ?? sessionQuery.error
  const agentDialogSessionId = sessionView?.session.agentDialogSessionId
  const refetchWorkspaceFiles = filesQuery.refetch
  const refetchWorkspaceChanges = changesQuery.refetch
  const providerCapabilities = providerCatalogQuery.data?.providers.find(
    (provider) => provider.id === sessionView?.session.provider,
  )?.capabilities
  const runtimeChangedFilesKey = useMemo(
    () => workspaceChangeSyncKey(runtimeState.changedFiles),
    [runtimeState.changedFiles],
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
    if (!agentDialogSessionId) {
      syncedWorkspaceChangeRef.current = { changeKey: "" }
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
    void refetchWorkspaceFiles()
    void refetchWorkspaceChanges()
  }, [agentDialogSessionId, refetchWorkspaceChanges, refetchWorkspaceFiles, runtimeChangedFilesKey])

  function onFileOpen(file: OpenedWorkspaceFile) {
    setOpenedFiles((previous) => {
      const index = previous.findIndex((item) => item.path === file.path)
      if (index < 0) {
        return [...previous, file]
      }
      return previous.map((item, current) => (current === index ? { ...item, ...file } : item))
    })
    setActiveToolTab(null)
    setActivePreviewTab(fileTabId(file.path))
  }

  function onCloseFile(path: string) {
    setOpenedFiles((previous) => previous.filter((item) => item.path !== path))
    setActivePreviewTab((previous) => (previous === fileTabId(path) ? RUNTIME_PREVIEW_TAB : previous))
  }

  function openTool(toolId: WorkspaceToolId) {
    if (toolId === "version-control") {
      setVersionControlTabOpen(true)
      setActiveToolTab("version-control")
      return
    }
    if (toolId === "terminal") {
      setTerminalTabOpen(true)
      setActiveToolTab("terminal")
      return
    }
    setActiveToolTab(null)
    if (toolId === "preview" || toolId === "editor") {
      setActivePreviewTab(RUNTIME_PREVIEW_TAB)
    }
  }

  function openNewToolTab() {
    setToolHubTabOpen(true)
    setActiveToolTab("tool-hub")
  }

  function closeToolHubTab() {
    setToolHubTabOpen(false)
    setActiveToolTab((previous) => (previous === "tool-hub" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeVersionControlTab() {
    setVersionControlTabOpen(false)
    setActiveToolTab((previous) => (previous === "version-control" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function closeTerminalTab() {
    setTerminalTabOpen(false)
    setActiveToolTab((previous) => (previous === "terminal" ? null : previous))
    setActivePreviewTab(RUNTIME_PREVIEW_TAB)
  }

  function changePreviewTab(tabId: string) {
    if (tabId === WORKSPACE_TOOL_HUB_TAB) {
      setToolHubTabOpen(true)
      setActiveToolTab("tool-hub")
      return
    }
    if (tabId === VERSION_CONTROL_TAB) {
      setVersionControlTabOpen(true)
      setActiveToolTab("version-control")
      return
    }
    if (tabId === TERMINAL_TAB) {
      setTerminalTabOpen(true)
      setActiveToolTab("terminal")
      return
    }
    setActiveToolTab(null)
    setActivePreviewTab(tabId)
  }

  const loadVersionControl = useCallback(async () => {
    if (!sessionView) {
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
        getProjectGitRemote(projectId),
      ])
      setGitStatus(status)
      setGitLog(log)
      setGitRemote(remote)
    } catch (error) {
      setGitError(error instanceof Error ? error.message : "版本控制信息读取失败")
    } finally {
      setGitLoading(false)
    }
  }, [projectId, sessionView])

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
    const remote = await updateProjectGitRemote(projectId, input)
    setGitRemote(remote)
  }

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
              loading={filesQuery.isFetching}
              onRefresh={() => filesQuery.refetch()}
              onFileOpen={onFileOpen}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={50} minSize={30}>
              <RuntimePreviewPanel
                preview={previewQuery.data}
                loading={previewQuery.isFetching}
                onRefresh={() => previewQuery.refetch()}
                openedFiles={openedFiles}
                activeTab={
                  activeToolTab === "tool-hub"
                    ? WORKSPACE_TOOL_HUB_TAB
                    : activeToolTab === "version-control"
                      ? VERSION_CONTROL_TAB
                      : activeToolTab === "terminal"
                        ? TERMINAL_TAB
                        : activePreviewTab
                }
                onTabChange={changePreviewTab}
                onCloseFile={onCloseFile}
                onOpenNewTab={openNewToolTab}
                toolHubOpen={toolHubTabOpen}
                onCloseToolHub={closeToolHubTab}
                toolHub={<WorkspaceToolHub onOpenTool={openTool} />}
                versionControlOpen={versionControlTabOpen}
                onCloseVersionControl={closeVersionControlTab}
                terminalOpen={terminalTabOpen}
                onCloseTerminalTab={closeTerminalTab}
                terminal={<TerminalPanel variant="expanded" />}
                bottomTerminal={<TerminalPanel variant="compact" />}
                versionControl={
                  <VersionControlPanel
                    projectId={projectId}
                    gitStatus={gitStatus}
                    gitLog={gitLog}
                    gitRemote={gitRemote}
                    loading={gitLoading}
                    error={gitError}
                    loadStatus={loadVersionControl}
                    loadCommitDiff={loadGitCommitDiff}
                    saveRemote={saveGitRemote}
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
              loading={filesQuery.isFetching}
              onRefresh={() => filesQuery.refetch()}
              onFileOpen={onFileOpen}
            />
          </TabsContent>
          <TabsContent value="preview" className="min-h-0 flex-1">
            <RuntimePreviewPanel
              preview={previewQuery.data}
              loading={previewQuery.isFetching}
              onRefresh={() => previewQuery.refetch()}
              openedFiles={openedFiles}
              activeTab={
                activeToolTab === "tool-hub"
                  ? WORKSPACE_TOOL_HUB_TAB
                  : activeToolTab === "version-control"
                    ? VERSION_CONTROL_TAB
                    : activeToolTab === "terminal"
                      ? TERMINAL_TAB
                      : activePreviewTab
              }
              onTabChange={changePreviewTab}
              onCloseFile={onCloseFile}
              onOpenNewTab={openNewToolTab}
              toolHubOpen={toolHubTabOpen}
              onCloseToolHub={closeToolHubTab}
              toolHub={<WorkspaceToolHub onOpenTool={openTool} />}
              versionControlOpen={versionControlTabOpen}
              onCloseVersionControl={closeVersionControlTab}
              terminalOpen={terminalTabOpen}
              onCloseTerminalTab={closeTerminalTab}
              versionControl={
                <VersionControlPanel
                  projectId={projectId}
                  gitStatus={gitStatus}
                  gitLog={gitLog}
                  gitRemote={gitRemote}
                  loading={gitLoading}
                  error={gitError}
                  loadStatus={loadVersionControl}
                  loadCommitDiff={loadGitCommitDiff}
                  saveRemote={saveGitRemote}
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

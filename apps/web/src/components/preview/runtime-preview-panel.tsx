import { ArrowLeftRight, Cloud, Code2, ExternalLink, FileText, Loader2, MonitorPlay, Network, Plus, RefreshCw, Settings2, SquareTerminal, TriangleAlert, X } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"
import { cn } from "@/lib/utils"
import { buildRuntimePreviewTargets, type RuntimePreviewTarget } from "./runtime-preview-targets"
import { AGENT_DIALOG_SETTINGS_TAB, EDITOR_TAB, fileTabId, LOCAL_INTRANET_TAB, RUNTIME_PREVIEW_TAB, TERMINAL_TAB, VERSION_CONTROL_TAB, WORKSPACE_PREVIEW_SETTINGS_TAB, WORKSPACE_TOOL_HUB_TAB } from "./runtime-preview-tabs"
import { WorkspaceFilePreview, type OpenedPreviewFile } from "./workspace-file-preview"

export type { OpenedPreviewFile } from "./workspace-file-preview"

interface RuntimePreviewPanelProps {
  preview?: ProjectPreviewView
  previewTargets?: RuntimePreviewTarget[]
  loading: boolean
  onRefresh: () => void
  openedFiles?: OpenedPreviewFile[]
  activeTab?: string
  onTabChange?: (tabId: string) => void
  onCloseFile?: (path: string) => void
  onSaveFile?: (path: string, content: string) => Promise<void>
  onOpenNewTab?: () => void
  toolHubOpen?: boolean
  toolHub?: ReactNode
  onCloseToolHub?: () => void
  editorOpen?: boolean
  editor?: ReactNode
  onCloseEditor?: () => void
  versionControlOpen?: boolean
  versionControl?: ReactNode
  onCloseVersionControl?: () => void
  agentDialogSettingsOpen?: boolean
  agentDialogSettings?: ReactNode
  onCloseAgentDialogSettings?: () => void
  workspacePreviewSettingsOpen?: boolean
  workspacePreviewSettings?: ReactNode
  onCloseWorkspacePreviewSettings?: () => void
  terminalOpen?: boolean
  terminal?: ReactNode
  bottomTerminal?: ReactNode
  onCloseTerminalTab?: () => void
  localIntranetOpen?: boolean
  localIntranet?: ReactNode
  onCloseLocalIntranet?: () => void
}

export function RuntimePreviewPanel({
  preview,
  previewTargets,
  loading,
  onRefresh,
  openedFiles = [],
  activeTab = RUNTIME_PREVIEW_TAB,
  onTabChange,
  onCloseFile,
  onSaveFile,
  onOpenNewTab,
  toolHubOpen = false,
  toolHub,
  onCloseToolHub,
  editorOpen = false,
  editor,
  onCloseEditor,
  versionControlOpen = false,
  versionControl,
  onCloseVersionControl,
  agentDialogSettingsOpen = false,
  agentDialogSettings,
  onCloseAgentDialogSettings,
  workspacePreviewSettingsOpen = false,
  workspacePreviewSettings,
  onCloseWorkspacePreviewSettings,
  terminalOpen = false,
  terminal,
  bottomTerminal,
  onCloseTerminalTab,
  localIntranetOpen = false,
  localIntranet,
  onCloseLocalIntranet,
}: RuntimePreviewPanelProps) {
  const legacyPreviewTargets = useMemo(() => buildRuntimePreviewTargets({ preview }).targets, [preview])
  const availablePreviewTargets = previewTargets ?? legacyPreviewTargets
  const [selectedPreviewTargetId, setSelectedPreviewTargetId] = useState<string>()
  const [previewReloadKey, setPreviewReloadKey] = useState(0)
  const selectedPreviewTarget =
    availablePreviewTargets.find((target) => target.id === selectedPreviewTargetId) ?? availablePreviewTargets[0]
  const status = selectedPreviewTarget?.status ?? preview?.status ?? "not_configured"
  const ready = !!selectedPreviewTarget?.url
  const canSwitchPreview = availablePreviewTargets.length > 1
  const activeFile = toActiveFile(openedFiles, activeTab)

  function refreshPreview() {
    setPreviewReloadKey((current) => current + 1)
    onRefresh()
  }

  function switchPreviewTarget() {
    if (availablePreviewTargets.length < 2) {
      return
    }
    const currentIndex = availablePreviewTargets.findIndex((target) => target.id === selectedPreviewTarget?.id)
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % availablePreviewTargets.length
    setSelectedPreviewTargetId(availablePreviewTargets[nextIndex].id)
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-card">
      <div className="border-b px-2 py-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1 overflow-auto">
            <TabButton
              active={activeTab === RUNTIME_PREVIEW_TAB}
              label="预览"
              onClick={() => onTabChange?.(RUNTIME_PREVIEW_TAB)}
            />
            {openedFiles.map((file) => (
              <TabButton
                key={file.path}
                active={activeTab === fileTabId(file.path)}
                label={file.path.split("/").at(-1) ?? file.path}
                icon={<FileText className="size-3.5" />}
                onClick={() => onTabChange?.(fileTabId(file.path))}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseFile?.(file.path)
                    }}
                    aria-label={`关闭 ${file.path}`}
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ))}
            {toolHubOpen ? (
              <TabButton
                active={activeTab === WORKSPACE_TOOL_HUB_TAB}
                label="新标签页"
                icon={<Plus className="size-3.5" />}
                onClick={() => onTabChange?.(WORKSPACE_TOOL_HUB_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseToolHub?.()
                    }}
                    aria-label="关闭新标签页"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : onOpenNewTab ? (
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1 rounded-md border border-transparent px-2 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                onClick={onOpenNewTab}
              >
                <Plus className="size-3.5" />
                新标签页
              </button>
            ) : null}
            {editorOpen ? (
              <TabButton
                active={activeTab === EDITOR_TAB}
                label="编辑器"
                icon={<Code2 className="size-3.5" />}
                onClick={() => onTabChange?.(EDITOR_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseEditor?.()
                    }}
                    aria-label="关闭编辑器"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
            {versionControlOpen ? (
              <TabButton
                active={activeTab === VERSION_CONTROL_TAB}
                label="版本控制"
                onClick={() => onTabChange?.(VERSION_CONTROL_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseVersionControl?.()
                    }}
                    aria-label="关闭版本控制"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
            {agentDialogSettingsOpen ? (
              <TabButton
                active={activeTab === AGENT_DIALOG_SETTINGS_TAB}
                label="Agent Dialog 设置"
                icon={<Settings2 className="size-3.5" />}
                onClick={() => onTabChange?.(AGENT_DIALOG_SETTINGS_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseAgentDialogSettings?.()
                    }}
                    aria-label="关闭 Agent Dialog 设置"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
            {workspacePreviewSettingsOpen ? (
              <TabButton
                active={activeTab === WORKSPACE_PREVIEW_SETTINGS_TAB}
                label="预览设置"
                icon={<MonitorPlay className="size-3.5" />}
                onClick={() => onTabChange?.(WORKSPACE_PREVIEW_SETTINGS_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseWorkspacePreviewSettings?.()
                    }}
                    aria-label="关闭预览设置"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
            {terminalOpen ? (
              <TabButton
                active={activeTab === TERMINAL_TAB}
                label="终端"
                icon={<SquareTerminal className="size-3.5" />}
                onClick={() => onTabChange?.(TERMINAL_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseTerminalTab?.()
                    }}
                    aria-label="关闭终端标签"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
            {localIntranetOpen ? (
              <TabButton
                active={activeTab === LOCAL_INTRANET_TAB}
                label="内网穿透"
                icon={<Network className="size-3.5" />}
                onClick={() => onTabChange?.(LOCAL_INTRANET_TAB)}
                trailing={
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    onClick={(event) => {
                      event.stopPropagation()
                      onCloseLocalIntranet?.()
                    }}
                    aria-label="关闭内网穿透"
                  >
                    <X className="size-3" />
                  </button>
                }
              />
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label="刷新预览" onClick={refreshPreview} disabled={loading}>
              <RefreshCw className={loading ? "animate-spin" : undefined} />
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled>
              <Cloud data-icon="inline-start" />
              部署
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1">
          {activeTab === RUNTIME_PREVIEW_TAB ? (
            ready ? (
              <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b px-3 py-2">
              <div className="min-w-0 flex-1 rounded-md border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-medium text-foreground">{selectedPreviewTarget.label}</span>
                  <span className="min-w-0 truncate">{selectedPreviewTarget.url}</span>
                </div>
              </div>
              {canSwitchPreview ? (
                <Button type="button" size="sm" variant="outline" onClick={switchPreviewTarget}>
                  <ArrowLeftRight data-icon="inline-start" />
                  切换预览
                </Button>
              ) : null}
              <Button type="button" size="sm" variant="outline" asChild>
                <a href={selectedPreviewTarget.url} target="_blank" rel="noreferrer">
                  <ExternalLink data-icon="inline-start" />
                  打开预览
                </a>
              </Button>
            </div>
            <iframe
              key={`${selectedPreviewTarget.id}:${previewReloadKey}`}
              title="runtime-preview"
              src={selectedPreviewTarget.url}
              className="min-h-0 flex-1 bg-black"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
            />
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="flex size-16 items-center justify-center rounded-lg border bg-muted">
              {status === "starting" ? (
                <Loader2 className="size-7 animate-spin text-muted-foreground" />
              ) : status === "failed" ? (
                <TriangleAlert className="size-7 text-destructive" />
              ) : (
                <MonitorPlay className="size-7 text-muted-foreground" />
              )}
            </div>
            <div>
              <div className="font-medium">
                {status === "starting" ? "预览服务启动中" : status === "failed" ? "预览连接失败" : "预览暂未启动"}
              </div>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                {preview?.message ??
                  (status === "not_configured"
                    ? "启动默认预览后，这里会自动显示运行中的页面。"
                    : "当前阶段只打通项目、session、agent-dialog SSE 和 workspace 文件能力。")}
              </p>
            </div>
          </div>
        )) : activeFile ? (
          <WorkspaceFilePreview file={activeFile} onSave={onSaveFile} />
        ) : activeTab === EDITOR_TAB ? (
          editor ?? <EditorGuide />
        ) : activeTab === WORKSPACE_TOOL_HUB_TAB && toolHub ? (
          toolHub
        ) : activeTab === VERSION_CONTROL_TAB && versionControl ? (
          versionControl
        ) : activeTab === AGENT_DIALOG_SETTINGS_TAB && agentDialogSettings ? (
          agentDialogSettings
        ) : activeTab === WORKSPACE_PREVIEW_SETTINGS_TAB && workspacePreviewSettings ? (
          workspacePreviewSettings
        ) : activeTab === TERMINAL_TAB && terminal ? (
          terminal
        ) : activeTab === LOCAL_INTRANET_TAB && localIntranet ? (
          localIntranet
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            文件标签不存在或已关闭
          </div>
        )}
        </div>
        {activeTab !== TERMINAL_TAB ? bottomTerminal : null}
      </div>
    </section>
  )
}

function EditorGuide() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-muted/20 p-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-lg border bg-background">
        <Code2 className="size-7 text-muted-foreground" />
      </div>
      <div>
        <div className="font-medium">编辑器</div>
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
          点击左侧文件列表中的文件进行预览和修改
        </p>
      </div>
    </div>
  )
}

function TabButton({
  active,
  label,
  icon,
  trailing,
  onClick,
}: {
  active: boolean
  label: string
  icon?: ReactNode
  trailing?: ReactNode
  onClick: () => void
}) {
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return
    }
    event.preventDefault()
    onClick()
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        "inline-flex h-8 cursor-default items-center gap-1 rounded-md border px-2 text-xs",
        active ? "bg-muted text-foreground" : "bg-background text-muted-foreground hover:bg-muted/60",
      )}
    >
      {icon}
      <span className="max-w-40 truncate">{label}</span>
      {trailing}
    </div>
  )
}

function toActiveFile(files: OpenedPreviewFile[], activeTab: string) {
  if (!activeTab.startsWith("file:")) {
    return null
  }
  const path = activeTab.slice("file:".length)
  return files.find((file) => file.path === path) ?? null
}

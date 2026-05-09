import { ExternalLink, FileText, Loader2, MonitorPlay, RefreshCw, TriangleAlert, X } from "lucide-react"
import type { ReactNode } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"
import { cn } from "@/lib/utils"
import { fileTabId, RUNTIME_PREVIEW_TAB } from "./runtime-preview-tabs"

interface RuntimePreviewPanelProps {
  preview?: ProjectPreviewView
  loading: boolean
  onRefresh: () => void
  openedFiles?: OpenedPreviewFile[]
  activeTab?: string
  onTabChange?: (tabId: string) => void
  onCloseFile?: (path: string) => void
}

export interface OpenedPreviewFile {
  path: string
  content?: string
  truncated?: boolean
  error?: string
}

export function RuntimePreviewPanel({
  preview,
  loading,
  onRefresh,
  openedFiles = [],
  activeTab = RUNTIME_PREVIEW_TAB,
  onTabChange,
  onCloseFile,
}: RuntimePreviewPanelProps) {
  const status = preview?.status ?? "not_configured"
  const ready = status === "ready" && !!preview?.url
  const activeFile = toActiveFile(openedFiles, activeTab)

  return (
    <section className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div>
          <div className="text-sm font-semibold">运行预览</div>
          <div className="text-xs text-muted-foreground">
            {ready ? "已连接运行预览 URL" : "后续接入端口发现和预览 URL"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" size="icon" variant="ghost" aria-label="刷新预览" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : undefined} />
          </Button>
          <Badge variant={status === "ready" ? "secondary" : status === "failed" ? "destructive" : "outline"}>
            {status}
          </Badge>
        </div>
      </div>

      <div className="border-b px-2 py-1">
        <div className="flex items-center gap-1 overflow-auto">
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
        </div>
      </div>

      {activeTab === RUNTIME_PREVIEW_TAB ? (
        ready ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b px-3 py-2">
              <div className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                {preview.url}
              </div>
              <Button type="button" size="sm" variant="outline" asChild>
                <a href={preview.url!} target="_blank" rel="noreferrer">
                  <ExternalLink data-icon="inline-start" />
                  打开预览
                </a>
              </Button>
            </div>
            <iframe
              title="runtime-preview"
              src={preview.url!}
              className="min-h-0 flex-1 bg-black"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
            />
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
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
                {status === "starting" ? "预览服务启动中" : status === "failed" ? "预览连接失败" : "预览能力暂未配置"}
              </div>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                {preview?.message ??
                  (status === "not_configured"
                    ? "未检测到可用 preview 端口，可通过 VIBE_WORK_PREVIEW_PORT 设置默认端口。"
                    : "当前阶段只打通项目、session、agent-dialog SSE 和 workspace 文件能力。")}
              </p>
            </div>
          </div>
        )
      ) : activeFile ? (
        <FilePreview file={activeFile} />
      ) : (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          文件标签不存在或已关闭
        </div>
      )}
    </section>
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
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs",
        active ? "bg-muted text-foreground" : "bg-background text-muted-foreground hover:bg-muted/60",
      )}
    >
      {icon}
      <span className="max-w-40 truncate">{label}</span>
      {trailing}
    </button>
  )
}

function FilePreview({ file }: { file: OpenedPreviewFile }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2 text-xs">
        <span className="truncate">{file.path}</span>
        {file.truncated ? <Badge variant="outline">已截断</Badge> : null}
      </div>
      {file.error ? (
        <div className="m-3 rounded-md border border-destructive/40 px-3 py-2 text-xs text-destructive">{file.error}</div>
      ) : (
        <pre className="min-h-0 flex-1 overflow-auto p-3 text-xs leading-5">{file.content ?? ""}</pre>
      )}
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

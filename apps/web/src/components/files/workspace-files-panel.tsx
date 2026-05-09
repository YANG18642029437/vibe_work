import { useMemo, useState } from "react"
import { File, Folder, RefreshCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { readWorkspaceFile, type WorkspaceFileList, type WorkspaceFileRead } from "@/lib/api/agent-dialog-client"
import type { ChangedFile } from "@/lib/agent-events/event-reducer"
import { cn } from "@/lib/utils"

interface WorkspaceFilesPanelProps {
  files?: WorkspaceFileList
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  runtimeAccessToken?: string
  changedFiles: ChangedFile[]
  loading?: boolean
  onRefresh: () => void
  onFileOpen?: (file: OpenedWorkspaceFile) => void
}

export interface OpenedWorkspaceFile {
  path: string
  content?: string
  truncated?: boolean
  error?: string
}

export function WorkspaceFilesPanel({
  files,
  agentDialogBaseUrl,
  agentDialogSessionId,
  runtimeAccessToken,
  changedFiles,
  loading,
  onRefresh,
  onFileOpen,
}: WorkspaceFilesPanelProps) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [reading, setReading] = useState(false)

  const entries = useMemo(() => files?.entries ?? [], [files?.entries])

  const selectedPathActive = selectedPath && entries.some((entry) => entry.path === selectedPath) ? selectedPath : null

  async function onSelectFile(path: string) {
    setSelectedPath(path)
    if (!agentDialogBaseUrl || !agentDialogSessionId) {
      onFileOpen?.({
        path,
        error: "当前会话未准备好，暂时无法读取文件",
      })
      return
    }

    setReading(true)
    try {
      const result = await readWorkspaceFile({
        agentDialogBaseUrl,
        agentDialogSessionId,
        path,
        accessToken: runtimeAccessToken,
      })
      onFileOpen?.(toOpenedFile(result))
    } catch (error) {
      onFileOpen?.({
        path,
        error: error instanceof Error ? error.message : "文件读取失败",
      })
    } finally {
      setReading(false)
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col border-r bg-background">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">Sandbox Workspace</div>
          <div className="truncate text-xs text-muted-foreground">{files?.workspacePath ?? "等待 sandbox ready"}</div>
        </div>
        <Button variant="ghost" size="icon" onClick={onRefresh} disabled={loading} aria-label="刷新文件">
          <RefreshCcw className={loading ? "animate-spin" : undefined} />
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="flex flex-col gap-1 p-4">
            {entries.length === 0 ? (
              <div className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
                暂无可展示文件，请先创建/恢复 session 后刷新
              </div>
            ) : null}
            {entries.map((entry) => (
              <button
                key={entry.path}
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                  entry.type === "file" ? "cursor-pointer" : "cursor-default text-muted-foreground",
                  selectedPathActive === entry.path ? "bg-muted" : "",
                )}
                onClick={entry.type === "file" ? () => void onSelectFile(entry.path) : undefined}
                style={{ paddingLeft: `${entry.depth * 12}px` }}
                disabled={entry.type !== "file"}
              >
                {entry.type === "directory" ? <Folder className="size-4 shrink-0" /> : <File className="size-4 shrink-0" />}
                <span className="truncate">{entry.name}</span>
              </button>
            ))}
            {reading ? (
              <div className="mt-2 rounded-md border px-3 py-2 text-xs text-muted-foreground">正在读取文件...</div>
            ) : null}
            {!reading && changedFiles.length > 0 ? (
              <div className="mt-2 space-y-2">
                <div className="text-xs font-medium text-muted-foreground">最近变更</div>
                {changedFiles.map((changedFile) => (
                  <div key={changedFile.path} className="rounded-md border px-3 py-2 text-xs">
                    <div className="font-medium">{changedFile.path}</div>
                    <div className="mt-1 text-muted-foreground">{changedFile.changeType}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </ScrollArea>
      </div>
    </section>
  )
}

function toOpenedFile(result: WorkspaceFileRead): OpenedWorkspaceFile {
  return {
    path: result.path,
    content: result.content,
    truncated: result.truncated,
  }
}

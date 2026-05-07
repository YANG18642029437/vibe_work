import { File, Folder, RefreshCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { FileListView } from "@/lib/api/control-plane-client"
import type { ChangedFile } from "@/lib/agent-events/event-reducer"

interface WorkspaceFilesPanelProps {
  files?: FileListView
  changedFiles: ChangedFile[]
  loading?: boolean
  onRefresh: () => void
}

export function WorkspaceFilesPanel({ files, changedFiles, loading, onRefresh }: WorkspaceFilesPanelProps) {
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
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-2 p-4">
          <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
            <Folder className="size-4" />
            <span>Projects</span>
          </div>
          <div className="ml-4 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground">
            <File className="size-4" />
            <span>工作区文件树将在 OpenSandbox 文件能力接入后展示</span>
          </div>
          {changedFiles.length > 0 ? (
            <div className="mt-4 flex flex-col gap-2">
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
    </section>
  )
}

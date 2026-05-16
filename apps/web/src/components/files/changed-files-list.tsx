import { FileClock, FilePlus2, FileX2, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { ChangedFile } from "@/lib/agent-events/event-reducer"

interface ChangedFilesListProps {
  changedFiles: ChangedFile[]
  onOpenFile: (path: string) => void
}

export function ChangedFilesList({ changedFiles, onOpenFile }: ChangedFilesListProps) {
  if (changedFiles.length === 0) {
    return null
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="text-xs font-medium text-muted-foreground">最近变更</div>
      {changedFiles.map((file) => {
        const deleted = file.changeType === "deleted"
        const Icon = iconForChange(file.changeType)
        return (
          <Button
            key={file.path}
            type="button"
            variant="outline"
            className="h-auto w-full justify-start gap-2 px-3 py-2 text-left"
            onClick={() => onOpenFile(file.path)}
          >
            <Icon className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">{file.path}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {labelForChange(file.changeType)}
                {file.gitStatus ? ` · ${file.gitStatus}` : ""}
                {deleted ? " · 文件可能已删除" : ""}
              </span>
            </span>
          </Button>
        )
      })}
    </div>
  )
}

function iconForChange(changeType: ChangedFile["changeType"]) {
  if (changeType === "created") return FilePlus2
  if (changeType === "deleted") return FileX2
  if (changeType === "updated") return Pencil
  return FileClock
}

function labelForChange(changeType: ChangedFile["changeType"]) {
  if (changeType === "created") return "新增"
  if (changeType === "deleted") return "删除"
  return "修改"
}

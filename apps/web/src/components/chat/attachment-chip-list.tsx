import { FileText, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { UploadedFile } from "@/lib/api/agent-dialog-client"

export function AttachmentChipList({
  attachments,
  onRemove,
}: {
  attachments: UploadedFile[]
  onRemove: (uploadId: string) => void
}) {
  if (attachments.length === 0) {
    return null
  }

  return (
    <div className="flex min-w-0 flex-wrap gap-1.5" aria-label="已选择附件">
      {attachments.map((attachment) => (
        <span
          key={attachment.uploadId}
          className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border bg-muted/50 px-2 py-1 text-xs text-foreground"
        >
          <FileText className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 max-w-32 truncate">{attachment.fileName}</span>
          <span className="shrink-0 text-muted-foreground">{formatBytes(attachment.sizeBytes)}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-5"
            aria-label={`移除附件 ${attachment.fileName}`}
            onClick={() => onRemove(attachment.uploadId)}
          >
            <X className="size-3" />
          </Button>
        </span>
      ))}
    </div>
  )
}

function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

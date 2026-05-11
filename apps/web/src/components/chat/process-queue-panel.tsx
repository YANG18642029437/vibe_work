import { Loader2, X } from "lucide-react"
import type { ProcessQueueView } from "@/lib/api/agent-dialog-client"
import { Button } from "@/components/ui/button"

interface ProcessQueuePanelProps {
  queue: ProcessQueueView | null
  updatingRunId: string | null
  onCancelQueuedRun: (runId: string) => void
}

export function ProcessQueuePanel({ queue, updatingRunId, onCancelQueuedRun }: ProcessQueuePanelProps) {
  if (!queue || (queue.queuedCount === 0 && !queue.activeRun && !queue.lastRun)) {
    return null
  }

  return (
    <div className="border-t px-3 py-2 text-xs">
      <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
        {queue.activeRun ? <Loader2 className="size-3.5 animate-spin" /> : null}
        <span>{labelForState(queue.processState)}</span>
        {queue.queuedCount > 0 ? <span>排队 {queue.queuedCount}</span> : null}
        {queue.lastRun ? <span className="truncate">上次 {labelForState(queue.lastRun.status)}</span> : null}
      </div>
      {queue.queuedMessages.map((message) => (
        <div key={message.runId} className="mt-2 flex min-w-0 items-center justify-between gap-2">
          <span className="truncate" title={message.textPreview ?? message.runId}>
            #{message.position + 1} {message.textPreview || message.runId}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`取消排队 ${message.runId}`}
            disabled={updatingRunId === message.runId}
            onClick={() => onCancelQueuedRun(message.runId)}
            className="size-7"
          >
            {updatingRunId === message.runId ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}
          </Button>
        </div>
      ))}
    </div>
  )
}

function labelForState(state: string): string {
  if (state === "running") {
    return "运行中"
  }
  if (state === "waiting_approval") {
    return "等待审批"
  }
  if (state === "cancelling" || state === "interrupting") {
    return "取消中"
  }
  if (state === "failed") {
    return "失败"
  }
  if (state === "queued") {
    return "排队中"
  }
  if (state === "completed") {
    return "完成"
  }
  if (state === "cancelled") {
    return "已取消"
  }
  if (state === "timeout") {
    return "超时"
  }
  return "空闲"
}

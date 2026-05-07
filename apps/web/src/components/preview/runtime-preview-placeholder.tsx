import { ExternalLink, MonitorPlay } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export function RuntimePreviewPlaceholder() {
  return (
    <section className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div>
          <div className="text-sm font-semibold">运行预览</div>
          <div className="text-xs text-muted-foreground">后续接入端口发现和预览 URL</div>
        </div>
        <Badge variant="outline">Todo</Badge>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="flex size-16 items-center justify-center rounded-lg border bg-muted">
          <MonitorPlay className="size-7 text-muted-foreground" />
        </div>
        <div>
          <div className="font-medium">预览能力暂不启用</div>
          <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            当前阶段只打通项目、session、agent-dialog SSE 和 workspace 文件占位。
          </p>
        </div>
        <Button variant="outline" disabled>
          <ExternalLink data-icon="inline-start" />
          打开预览
        </Button>
      </div>
    </section>
  )
}

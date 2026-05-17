import { Activity, Bot, ExternalLink, Play, Square } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { RunProfile, RunProfileRuntimeStateRecord } from "@/lib/api/agent-dialog-client"

interface RunProfileStatusPanelProps {
  profile: RunProfile
  state?: RunProfileRuntimeStateRecord
  externalUrl?: string | null
  starting?: boolean
  stopping?: boolean
  onStartProfile: (profileId: string) => void
  onStopProfile?: (profileId: string) => void
  onAskAiDiagnose: (profileId: string) => void
}

export function RunProfileStatusPanel({
  profile,
  state,
  externalUrl,
  starting = false,
  stopping = false,
  onStartProfile,
  onStopProfile,
  onAskAiDiagnose,
}: RunProfileStatusPanelProps) {
  const status = state?.status ?? "idle"
  return (
    <aside className="flex h-full min-h-0 flex-col border-l bg-muted/20">
      <div className="space-y-3 border-b p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">运行状态</div>
            <div className="mt-1 text-xs text-muted-foreground">{profile.name}</div>
          </div>
          <Badge variant={status === "running" ? "default" : status === "failed" ? "destructive" : "outline"}>
            {status}
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={starting}
            onClick={() => onStartProfile(profile.profileId)}
            aria-label="启动 Profile"
          >
            <Play data-icon="inline-start" />
            启动
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!onStopProfile || stopping}
            onClick={() => onStopProfile?.(profile.profileId)}
            aria-label="停止 Profile"
          >
            <Square data-icon="inline-start" />
            停止
          </Button>
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => onAskAiDiagnose(profile.profileId)}
          aria-label="让 AI 诊断"
        >
          <Bot data-icon="inline-start" />
          让 AI 诊断
        </Button>
      </div>

      <div className="space-y-4 p-4 text-sm">
        <StatusRow label="PID" value={state?.pid ? String(state.pid) : "-"} />
        <StatusRow label="更新时间" value={state?.updatedAt ?? "-"} />
        {state?.url ? <PreviewLink label="内部地址" url={state.url} /> : null}
        {externalUrl ? <PreviewLink label="外部访问" url={externalUrl} /> : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t">
        <div className="flex items-center gap-2 px-4 py-3 text-xs font-medium text-muted-foreground">
          <Activity className="size-3.5" />
          运行日志
        </div>
        <pre className="min-h-0 flex-1 overflow-auto bg-background p-4 text-xs leading-5 text-muted-foreground">
          {(state?.logs.length ? state.logs : ["暂无日志"]).join("\n")}
        </pre>
      </div>
    </aside>
  )
}

function PreviewLink({ label, url }: { label: string; url: string }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <a
        className="flex items-center gap-2 text-xs text-primary underline-offset-4 hover:underline"
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        <ExternalLink className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate font-mono">{url}</span>
      </a>
    </div>
  )
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate font-mono">{value}</span>
    </div>
  )
}

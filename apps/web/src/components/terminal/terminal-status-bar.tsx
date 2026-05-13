import { Maximize2, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { TerminalConnectionStatus, TerminalPanelVariant } from "./terminal-session-provider"

interface TerminalStatusBarProps {
  variant: TerminalPanelVariant
  cwd?: string
  connectionStatus: TerminalConnectionStatus
  processStatus: string
  exitCode?: number
  errorMessage?: string
  onClear: () => void
  onCloseTerminal: () => void
}

export function TerminalStatusBar({
  variant,
  cwd,
  connectionStatus,
  processStatus,
  exitCode,
  errorMessage,
  onClear,
  onCloseTerminal,
}: TerminalStatusBarProps) {
  return (
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-3 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <span className="font-medium text-foreground">终端</span>
        <span className="truncate text-muted-foreground">{cwd ?? "等待 sandbox session"}</span>
        <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
          {connectionLabel(connectionStatus)} · {processStatus}
          {exitCode !== undefined ? ` · ${exitCode}` : ""}
        </span>
        {errorMessage ? <span className="truncate text-destructive">{errorMessage}</span> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {variant === "compact" ? <Maximize2 className="size-3.5 text-muted-foreground" /> : null}
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onClear}>
          <RotateCcw className="size-3.5" />
          清屏
        </Button>
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onCloseTerminal}>
          <Trash2 className="size-3.5" />
          关闭终端
        </Button>
      </div>
    </div>
  )
}

function connectionLabel(status: TerminalConnectionStatus) {
  const mapping: Record<TerminalConnectionStatus, string> = {
    idle: "未启动",
    connecting: "连接中",
    connected: "已连接",
    reconnecting: "重连中",
    closed: "已关闭",
    failed: "失败",
  }
  return mapping[status]
}

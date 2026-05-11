import { CircleStop, Clock3, Loader2, Mic, Paperclip, Send, Slash } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import { ModeSelector } from "./mode-selector"
import type { PermissionModeValue } from "./permission-mode"

interface MessageInputToolbarProps {
  permissionMode: PermissionModeValue
  updatingPermissionMode: boolean
  onPermissionModeChange: (value: PermissionModeValue) => void
  showAttachmentButton: boolean
  onAttachmentClick: () => void
  onCycleThinkingMode: () => void
  thinkingDisabled: boolean
  thinkingLabel: string
  onVoiceClick: () => void
  slashCommands: string[]
  showSlashMenu: boolean
  onToggleSlashMenu: () => void
  contextUsage: SessionRuntimeState["contextUsage"]
  showStopButton: boolean
  canQueue: boolean
  showSendButton: boolean
  interrupting: boolean
  sending: boolean
  sendDisabled: boolean
  hasMessageToSend: boolean
  onInterrupt: () => void
}

export function MessageInputToolbar({
  permissionMode,
  updatingPermissionMode,
  onPermissionModeChange,
  showAttachmentButton,
  onAttachmentClick,
  onCycleThinkingMode,
  thinkingDisabled,
  thinkingLabel,
  onVoiceClick,
  slashCommands,
  showSlashMenu,
  onToggleSlashMenu,
  contextUsage,
  showStopButton,
  canQueue,
  showSendButton,
  interrupting,
  sending,
  sendDisabled,
  hasMessageToSend,
  onInterrupt,
}: MessageInputToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <ModeSelector value={permissionMode} disabled={updatingPermissionMode} onModeChange={onPermissionModeChange} />

        {showAttachmentButton ? (
          <Button type="button" variant="outline" size="icon-sm" aria-label="附件上传" onClick={onAttachmentClick}>
            <Paperclip />
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="思考模式"
          onClick={onCycleThinkingMode}
          title={thinkingLabel}
          disabled={thinkingDisabled}
        >
          <Clock3 />
        </Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label="语音输入" onClick={onVoiceClick}>
          <Mic />
        </Button>
        {slashCommands.length > 0 ? (
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="工具与 slash 命令"
            aria-pressed={showSlashMenu}
            onClick={onToggleSlashMenu}
          >
            <Slash />
          </Button>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <ContextUsageInline contextUsage={contextUsage} />
        {showStopButton ? (
          <Button type="button" variant="destructive" size="icon-lg" aria-label="中断运行" onClick={onInterrupt} disabled={interrupting}>
            {interrupting ? <Loader2 className="animate-spin" /> : <CircleStop />}
          </Button>
        ) : canQueue ? (
          <Button type="submit" variant="outline" size="sm" disabled={sendDisabled} aria-label="加入队列">
            Queue
          </Button>
        ) : showSendButton ? (
          <Button type="submit" size="icon-lg" disabled={sendDisabled || !hasMessageToSend} aria-label="发送消息">
            {sending || updatingPermissionMode ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        ) : (
          <Button type="submit" size="icon-lg" disabled={sendDisabled || !hasMessageToSend} aria-label="发送消息">
            <Send />
          </Button>
        )}
      </div>
    </div>
  )
}

function ContextUsageInline({ contextUsage }: { contextUsage: SessionRuntimeState["contextUsage"] }) {
  const remainingPercent = resolveRemainingPercent(contextUsage)
  const usedPercent = clampPercent(100 - remainingPercent)
  const radius = 7
  const circumference = 2 * Math.PI * radius
  const dash = (usedPercent / 100) * circumference
  return (
    <div
      className="context-usage-inline"
      title={contextUsage?.source === "estimated" ? "estimated context remaining" : "context remaining"}
    >
      <svg
        className={cn(
          "context-usage-ring",
          usedPercent >= 90 ? "text-destructive" : usedPercent >= 75 ? "text-primary/70" : "text-muted-foreground",
        )}
        viewBox="0 0 20 20"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r={radius} className="context-usage-ring-track" />
        <circle
          cx="10"
          cy="10"
          r={radius}
          className="context-usage-ring-progress"
          strokeDasharray={`${dash} ${Math.max(0, circumference - dash)}`}
          transform="rotate(-90 10 10)"
        />
      </svg>
      <span className="context-usage-text">{`${remainingPercent}%`}</span>
    </div>
  )
}

function resolveRemainingPercent(contextUsage: SessionRuntimeState["contextUsage"]) {
  if (contextUsage && typeof contextUsage.remainingPercent === "number" && !Number.isNaN(contextUsage.remainingPercent)) {
    return clampPercent(contextUsage.remainingPercent)
  }
  return 100
}

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)))
}

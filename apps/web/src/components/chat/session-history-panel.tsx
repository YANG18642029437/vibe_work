import { useMemo, useState } from "react"
import { Archive, Check, History, Pencil, Star, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { SessionMetadata } from "@/lib/api/agent-dialog-client"
import { cn } from "@/lib/utils"

interface SessionHistoryPanelProps {
  sessions: SessionMetadata[]
  currentSessionId?: string
  updatingSessionId?: string
  className?: string
  onRename: (sessionId: string, title: string) => void
  onToggleStar: (sessionId: string, starred: boolean) => void
  onArchive: (sessionId: string) => void
}

export function SessionHistoryPanel({
  sessions,
  currentSessionId,
  updatingSessionId,
  className,
  onRename,
  onToggleStar,
  onArchive,
}: SessionHistoryPanelProps) {
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState("")
  const visibleSessions = useMemo(() => sortSessions(sessions), [sessions])

  function startRename(session: SessionMetadata) {
    setEditingSessionId(session.agentDialogSessionId)
    setDraftTitle(session.title)
  }

  function saveRename(session: SessionMetadata) {
    const nextTitle = draftTitle.trim()
    if (!nextTitle || nextTitle === session.title) {
      setEditingSessionId(null)
      return
    }
    onRename(session.agentDialogSessionId, nextTitle)
    setEditingSessionId(null)
  }

  return (
    <section className={cn("flex max-h-64 min-h-0 min-w-0 flex-col border-b bg-card", className)} aria-label="最近会话">
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 px-3">
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground">
          <History className="size-3.5 shrink-0" />
          <span className="truncate">最近会话</span>
        </div>
        <Badge variant="outline" className="h-5 shrink-0">
          {visibleSessions.length}
        </Badge>
      </div>
      <ScrollArea className="min-h-0 min-w-0">
        <ul className="flex min-w-0 flex-col gap-1 px-2 pb-2">
          {visibleSessions.map((session) => {
            const editing = editingSessionId === session.agentDialogSessionId
            const busy = updatingSessionId === session.agentDialogSessionId
            return (
              <li
                key={session.agentDialogSessionId}
                aria-label={session.title}
                className={cn(
                  "min-w-0 rounded-lg border px-2.5 py-2 text-xs transition-colors",
                  session.agentDialogSessionId === currentSessionId ? "border-primary/40 bg-primary/5" : "bg-background",
                )}
              >
                {editing ? (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Input
                      aria-label="会话标题"
                      value={draftTitle}
                      onChange={(event) => setDraftTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveRename(session)
                        if (event.key === "Escape") setEditingSessionId(null)
                      }}
                      className="h-7 min-w-0 flex-1"
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="保存标题"
                      onClick={() => saveRename(session)}
                    >
                      <Check />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label="取消重命名"
                      onClick={() => setEditingSessionId(null)}
                    >
                      <X />
                    </Button>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{session.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-muted-foreground">
                        <span>{session.provider}</span>
                        <span>{session.runnerMode}</span>
                        <span>{formatDateTime(session.lastSeenAt)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`${session.starred ? "取消收藏" : "收藏"} ${session.title}`}
                        disabled={busy}
                        onClick={() => onToggleStar(session.agentDialogSessionId, !session.starred)}
                      >
                        <Star className={cn(session.starred && "fill-current text-amber-500")} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`重命名 ${session.title}`}
                        disabled={busy}
                        onClick={() => startRename(session)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`归档 ${session.title}`}
                        disabled={busy}
                        onClick={() => onArchive(session.agentDialogSessionId)}
                      >
                        <Archive />
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </ScrollArea>
    </section>
  )
}

function sortSessions(sessions: SessionMetadata[]) {
  return [...sessions].sort((left, right) => {
    if (left.starred !== right.starred) {
      return left.starred ? -1 : 1
    }
    return new Date(right.lastSeenAt).getTime() - new Date(left.lastSeenAt).getTime()
  })
}

function formatDateTime(value: string) {
  if (!value) {
    return "-"
  }
  return value.replace("T", " ").slice(0, 16)
}

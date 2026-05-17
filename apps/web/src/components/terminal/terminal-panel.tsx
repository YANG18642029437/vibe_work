import { useEffect, useRef } from "react"
import { TerminalStatusBar } from "./terminal-status-bar"
import { useWorkspaceTerminal, type TerminalPanelVariant } from "./terminal-session-provider"
import { cn } from "@/lib/utils"

export function TerminalPanel({ variant }: { variant: TerminalPanelVariant }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const terminal = useWorkspaceTerminal()
  const { attach } = terminal

  useEffect(() => {
    if (!containerRef.current) {
      return
    }
    return attach(containerRef.current, variant)
  }, [attach, variant])

  return (
    <section
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden bg-[#080808] text-white",
        variant === "compact" ? "h-56 border-t" : "h-full rounded-none",
      )}
    >
      <TerminalStatusBar
        variant={variant}
        cwd={terminal.cwd}
        connectionStatus={terminal.connectionStatus}
        processStatus={terminal.processStatus}
        exitCode={terminal.exitCode}
        errorMessage={terminal.errorMessage}
        onClear={terminal.clear}
        onCloseTerminal={() => void terminal.closeTerminal()}
      />
      <div ref={containerRef} className="workspace-terminal__viewport min-h-0 flex-1" />
    </section>
  )
}

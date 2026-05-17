import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { FitAddon } from "@xterm/addon-fit"
import { WebLinksAddon } from "@xterm/addon-web-links"
import { Terminal } from "@xterm/xterm"
import {
  buildWorkspaceTerminalWebSocketUrl,
  createWorkspaceTerminal,
  deleteWorkspaceTerminal,
  type TerminalProcessStatus,
  type TerminalServerFrame,
} from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"

export type TerminalConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "closed" | "failed"
export type TerminalPanelVariant = "compact" | "expanded"

interface WorkspaceTerminalContextValue {
  terminalId?: string
  cwd?: string
  processStatus: TerminalProcessStatus | "idle"
  connectionStatus: TerminalConnectionStatus
  exitCode?: number
  errorMessage?: string
  attach: (element: HTMLDivElement, variant: TerminalPanelVariant) => () => void
  ensureStarted: () => Promise<void>
  clear: () => void
  closeTerminal: () => Promise<void>
}

const WorkspaceTerminalContext = createContext<WorkspaceTerminalContextValue | null>(null)

export function TerminalSessionProvider({ sessionView, children }: { sessionView?: ProjectSessionView; children: ReactNode }) {
  const [terminalId, setTerminalId] = useState<string | undefined>()
  const [cwd, setCwd] = useState<string | undefined>()
  const [processStatus, setProcessStatus] = useState<TerminalProcessStatus | "idle">("idle")
  const [connectionStatus, setConnectionStatus] = useState<TerminalConnectionStatus>("idle")
  const [exitCode, setExitCode] = useState<number | undefined>()
  const [errorMessage, setErrorMessage] = useState<string | undefined>()
  const xtermRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const creatingRef = useRef<Promise<void> | null>(null)
  const attachedElementRef = useRef<HTMLDivElement | null>(null)
  const resizeObserverRef = useRef<ResizeObserver | null>(null)
  const terminalIdRef = useRef<string | undefined>(undefined)
  const manualCloseRef = useRef(false)
  const reconnectTimerRef = useRef<number | undefined>(undefined)
  const restartTerminalRef = useRef<() => void>(() => undefined)

  useEffect(() => {
    terminalIdRef.current = terminalId
  }, [terminalId])

  useEffect(() => {
    window.clearTimeout(reconnectTimerRef.current)
    socketRef.current?.close()
    socketRef.current = null
    terminalIdRef.current = undefined
    manualCloseRef.current = false
    window.queueMicrotask(() => {
      setTerminalId(undefined)
      setCwd(undefined)
      setProcessStatus("idle")
      setConnectionStatus("idle")
      setExitCode(undefined)
      setErrorMessage(undefined)
    })
    xtermRef.current?.clear()
  }, [sessionView?.session.agentDialogSessionId])

  useEffect(() => {
    return () => {
      window.clearTimeout(reconnectTimerRef.current)
      socketRef.current?.close()
    }
  }, [])

  const getTerminal = useCallback(() => {
    if (!xtermRef.current) {
      const terminal = new Terminal({
        cursorBlink: true,
        cursorStyle: "block",
        convertEol: true,
        fontFamily: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        fontSize: 12,
        letterSpacing: 0,
        lineHeight: 1.35,
        scrollback: 2000,
        theme: {
          background: "#080808",
          foreground: "#e8e8ea",
          cursor: "#f8fafc",
          cursorAccent: "#09090b",
          selectionBackground: "#334155",
          black: "#111113",
          red: "#fb7185",
          green: "#34d399",
          yellow: "#fbbf24",
          blue: "#60a5fa",
          magenta: "#f472b6",
          cyan: "#22d3ee",
          white: "#e5e7eb",
          brightBlack: "#6b7280",
          brightWhite: "#ffffff",
        },
      })
      const fitAddon = new FitAddon()
      terminal.loadAddon(fitAddon)
      terminal.loadAddon(new WebLinksAddon())
      terminal.onData((data) => {
        const socket = socketRef.current
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "input", data }))
        }
      })
      xtermRef.current = terminal
      fitAddonRef.current = fitAddon
    }
    return xtermRef.current
  }, [])

  const sendResize = useCallback(() => {
    const terminal = xtermRef.current
    const fitAddon = fitAddonRef.current
    if (!terminal || !fitAddon || !attachedElementRef.current) {
      return
    }
    fitAddon.fit()
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "resize", cols: terminal.cols, rows: terminal.rows }))
    }
  }, [])

  const scheduleTerminalRestart = useCallback((message?: string) => {
    window.clearTimeout(reconnectTimerRef.current)
    terminalIdRef.current = undefined
    creatingRef.current = null
    setTerminalId(undefined)
    setProcessStatus("idle")
    setConnectionStatus("reconnecting")
    if (message) {
      setErrorMessage(message)
    }
    const socket = socketRef.current
    socketRef.current = null
    socket?.close()
    reconnectTimerRef.current = window.setTimeout(() => {
      restartTerminalRef.current()
    }, 250)
  }, [])

  const connectSocket = useCallback(
    (webSocketUrl: string) => {
      if (!sessionView) {
        return
      }
      socketRef.current?.close()
      const socket = new WebSocket(
        buildWorkspaceTerminalWebSocketUrl({
          agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
          webSocketUrl,
          accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        }),
      )
      socketRef.current = socket
      setConnectionStatus("connecting")
      socket.addEventListener("open", () => {
        setConnectionStatus("connected")
        window.setTimeout(sendResize, 0)
      })
      socket.addEventListener("message", (event) => {
        let frame: TerminalServerFrame
        try {
          frame = JSON.parse(String(event.data)) as TerminalServerFrame
        } catch {
          setErrorMessage("终端返回了无法解析的消息")
          return
        }
        if (frame.type === "ready") {
          setTerminalId(frame.terminalId)
          setCwd(frame.cwd)
          setConnectionStatus("connected")
          return
        }
        if (frame.type === "data") {
          getTerminal().write(frame.data)
          return
        }
        if (frame.type === "status") {
          setProcessStatus(frame.status)
          setExitCode(frame.exitCode)
          return
        }
        if (frame.type === "error") {
          if (frame.message === "TERMINAL_NOT_FOUND") {
            scheduleTerminalRestart("终端已失效，正在重新创建...")
            return
          }
          setErrorMessage(frame.message)
          setConnectionStatus("failed")
          return
        }
        if (frame.type === "closed") {
          setConnectionStatus("closed")
        }
      })
      socket.addEventListener("close", () => {
        if (socketRef.current === socket) {
          socketRef.current = null
        }
        if (manualCloseRef.current) {
          manualCloseRef.current = false
          return
        }
        setConnectionStatus((current) => {
          if (current === "closed" || current === "failed") {
            return current
          }
          scheduleTerminalRestart()
          return "reconnecting"
        })
      })
      socket.addEventListener("error", () => {
        setConnectionStatus("failed")
        setErrorMessage("终端连接失败")
      })
    },
    [getTerminal, scheduleTerminalRestart, sendResize, sessionView],
  )

  const ensureStarted = useCallback(async () => {
    if (!sessionView) {
      return
    }
    const socket = socketRef.current
    if (terminalIdRef.current && socket && socket.readyState !== WebSocket.CLOSED && socket.readyState !== WebSocket.CLOSING) {
      return
    }
    if (creatingRef.current) {
      return creatingRef.current
    }
    setConnectionStatus("connecting")
    setErrorMessage(undefined)
    const task = createWorkspaceTerminal({
      agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
      agentDialogSessionId: sessionView.session.agentDialogSessionId,
      accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      cwd: sessionView.sandbox.workspacePath,
      cols: xtermRef.current?.cols,
      rows: xtermRef.current?.rows,
    })
      .then((created) => {
        terminalIdRef.current = created.terminalId
        setTerminalId(created.terminalId)
        setCwd(created.cwd)
        setProcessStatus(created.status)
        connectSocket(created.webSocketUrl)
      })
      .catch((error) => {
        setConnectionStatus("failed")
        setErrorMessage(error instanceof Error ? error.message : "终端创建失败")
      })
      .finally(() => {
        creatingRef.current = null
      })
    creatingRef.current = task
    return task
  }, [connectSocket, sessionView])

  useEffect(() => {
    restartTerminalRef.current = () => {
      void ensureStarted()
    }
  }, [ensureStarted])

  const attach = useCallback(
    (element: HTMLDivElement, variant: TerminalPanelVariant) => {
      const terminal = getTerminal()
      attachedElementRef.current = element
      element.replaceChildren()
      if (terminal.element) {
        element.appendChild(terminal.element)
        terminal.refresh(0, Math.max(0, terminal.rows - 1))
      } else {
        terminal.open(element)
      }
      resizeObserverRef.current?.disconnect()
      resizeObserverRef.current = new ResizeObserver(() => sendResize())
      resizeObserverRef.current.observe(element)
      window.requestAnimationFrame(() => {
        sendResize()
        terminal.refresh(0, Math.max(0, terminal.rows - 1))
      })
      window.setTimeout(() => {
        sendResize()
        terminal.refresh(0, Math.max(0, terminal.rows - 1))
      }, variant === "expanded" ? 80 : 120)
      void ensureStarted()
      return () => {
        resizeObserverRef.current?.disconnect()
        resizeObserverRef.current = null
        if (attachedElementRef.current === element) {
          attachedElementRef.current = null
        }
      }
    },
    [ensureStarted, getTerminal, sendResize],
  )

  const clear = useCallback(() => {
    xtermRef.current?.clear()
    const socket = socketRef.current
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "clear" }))
    }
  }, [])

  const closeTerminal = useCallback(async () => {
    const currentTerminalId = terminalIdRef.current
    const socket = socketRef.current
    manualCloseRef.current = true
    window.clearTimeout(reconnectTimerRef.current)
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "close" }))
    }
    socket?.close()
    socketRef.current = null
    if (sessionView && currentTerminalId) {
      await deleteWorkspaceTerminal({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        terminalId: currentTerminalId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      }).catch(() => undefined)
    }
    terminalIdRef.current = undefined
    setTerminalId(undefined)
    setProcessStatus("idle")
    setConnectionStatus("closed")
  }, [sessionView])

  const value = useMemo<WorkspaceTerminalContextValue>(
    () => ({
      terminalId,
      cwd,
      processStatus,
      connectionStatus,
      exitCode,
      errorMessage,
      attach,
      ensureStarted,
      clear,
      closeTerminal,
    }),
    [attach, clear, closeTerminal, connectionStatus, cwd, ensureStarted, errorMessage, exitCode, processStatus, terminalId],
  )

  return <WorkspaceTerminalContext.Provider value={value}>{children}</WorkspaceTerminalContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceTerminal() {
  const value = useContext(WorkspaceTerminalContext)
  if (!value) {
    throw new Error("useWorkspaceTerminal must be used inside TerminalSessionProvider")
  }
  return value
}

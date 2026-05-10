import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react"
import {
  Check,
  CircleStop,
  Clock3,
  Loader2,
  Mic,
  Paperclip,
  Send,
  Slash,
  Terminal,
  TriangleAlert,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { interruptAgentRun, resolveApproval, sendAgentMessage, setAgentPermissionMode } from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AgentMessageList } from "@/components/chat/message-list"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

interface AgentDialogPanelProps {
  sessionView?: ProjectSessionView
  runtimeState: SessionRuntimeState
  connecting: boolean
}

type PermissionModeValue = "default" | "acceptEdits" | "plan" | "bypassPermissions"
const RUMINATING_HINTS = [
  "Ruminating...",
  "整理上下文中...",
  "检索和归纳信息中...",
  "构建可执行答案中...",
]

export function AgentDialogPanel({ sessionView, runtimeState, connecting }: AgentDialogPanelProps) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [interrupting, setInterrupting] = useState(false)
  const [updatingPermissionMode, setUpdatingPermissionMode] = useState(false)
  const [resolvingApprovalId, setResolvingApprovalId] = useState<string | null>(null)
  const [showSlashMenu, setShowSlashMenu] = useState(false)
  const [thinkingMode, setThinkingMode] = useState<"off" | "auto" | "on">("auto")
  const [permissionModeOverride, setPermissionModeOverride] = useState<PermissionModeValue | undefined>(undefined)
  const [selectedModelOverride, setSelectedModelOverride] = useState<string | undefined>(undefined)
  const [runtimeHintIndex, setRuntimeHintIndex] = useState(0)
  const contextUsage = runtimeState.contextUsage ?? estimateContextUsage(runtimeState)
  const permissionMode =
    permissionModeOverride ?? normalizePermissionMode(runtimeState.permissionMode ?? sessionView?.runtimeDefaults.permissionMode)
  const modelValue = selectedModelOverride ?? runtimeState.model ?? sessionView?.runtimeDefaults.model ?? modelFallback(sessionView)
  const modelOptions = getModelOptions(sessionView, runtimeState.availableModels)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const scrollHostRef = useRef<HTMLDivElement>(null)
  const shouldStickToBottomRef = useRef(true)

  const slashCommands = useMemo(() => {
    if (runtimeState.slashCommands.length > 0) {
      return runtimeState.slashCommands
    }
    if (sessionView?.capabilities.supportsSlashTools) {
      return ["/model", "/permission", "/context", "/help"]
    }
    return [] as string[]
  }, [runtimeState.slashCommands, sessionView?.capabilities.supportsSlashTools])

  useEffect(() => {
    if (!showSlashMenu) {
      return
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) {
        setShowSlashMenu(false)
      }
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSlashMenu(false)
      }
    }
    window.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onEscape)
    return () => {
      window.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onEscape)
    }
  }, [showSlashMenu])

  useEffect(() => {
    if (runtimeState.processState !== "running") {
      return
    }
    const timer = window.setInterval(() => {
      setRuntimeHintIndex((current) => (current + 1) % RUMINATING_HINTS.length)
    }, 2200)
    return () => window.clearInterval(timer)
  }, [runtimeState.processState])

  useEffect(() => {
    const viewport = getScrollViewport(scrollHostRef.current)
    if (!viewport) {
      return
    }

    const onScroll = () => {
      shouldStickToBottomRef.current = isNearBottom(viewport)
    }
    onScroll()
    viewport.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      viewport.removeEventListener("scroll", onScroll)
    }
  }, [])

  useEffect(() => {
    const viewport = getScrollViewport(scrollHostRef.current)
    if (!viewport) {
      return
    }
    if (!shouldStickToBottomRef.current) {
      return
    }
    viewport.scrollTop = viewport.scrollHeight
  }, [
    runtimeState.renderItems.length,
    runtimeState.deferredMessages.length,
    runtimeState.pendingApprovals.length,
    runtimeState.processState,
    connecting,
  ])

  const composerUnavailable =
    connecting || !sessionView || runtimeState.composerDisabled || runtimeState.connectionState !== "connected"
  const isRunning =
    runtimeState.processState === "running" ||
    runtimeState.processState === "waiting_approval" ||
    runtimeState.processState === "interrupting"
  const canInterrupt =
    !composerUnavailable &&
    isRunning &&
    !!sessionView?.capabilities.supportsInterrupt &&
    runtimeState.connectionState === "connected"
  const sendDisabled = composerUnavailable || sending
  const hasMessageToSend = text.trim().length > 0
  const canQueue = isRunning && hasMessageToSend && !sendDisabled
  const showStopButton = canInterrupt && !hasMessageToSend
  const showSendButton = !showStopButton && !canQueue

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const message = text.trim()
    if (!message || !sessionView) {
      return
    }

    const queued = isRunning
    const thinkingEnabled = thinkingMode !== "off"
    setSending(true)
    try {
      const result = await sendAgentMessage({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        message: {
          deferred: queued,
          input: {
            text: message,
            attachments: [],
          },
          overrides: {
            model: modelValue,
            permissionMode,
            thinkingEnabled,
          },
          client: {
            browserClientId: sessionView.browserLease.browserClientId,
          },
        },
      })
      setText("")
      setShowSlashMenu(false)
      if (queued || (result.queuedPosition ?? 0) > 0) {
        toast.message(`已加入队列（位置 ${result.queuedPosition ?? 1}）`)
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "消息发送失败")
    } finally {
      setSending(false)
    }
  }

  async function onResolveApproval(approvalId: string, decision: "approved" | "denied") {
    if (!sessionView) {
      return
    }
    setResolvingApprovalId(approvalId)
    try {
      await resolveApproval({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        approvalId,
        decision,
        browserClientId: sessionView.browserLease.browserClientId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      toast.success(decision === "approved" ? "已批准" : "已拒绝")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "审批操作失败")
    } finally {
      setResolvingApprovalId(null)
    }
  }

  async function onInterrupt() {
    if (!sessionView || !canInterrupt) {
      return
    }

    setInterrupting(true)
    try {
      const result = await interruptAgentRun({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      if (!result.interrupted) {
        toast.message("当前没有可中断的运行任务")
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "中断失败")
    } finally {
      setInterrupting(false)
    }
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return
    }
    if (event.shiftKey || event.altKey) {
      return
    }
    if ((event.ctrlKey || event.metaKey) && isRunning) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
      return
    }
    if (event.ctrlKey || event.metaKey) {
      return
    }
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  }

  function onSelectSlashCommand(command: string) {
    const trimmed = text.trimEnd()
    setText(trimmed ? `${trimmed} ${command} ` : `${command} `)
    setShowSlashMenu(false)
  }

  async function onPermissionModeChange(value: string) {
    const nextMode = normalizePermissionMode(value)
    setPermissionModeOverride(nextMode)
    if (!sessionView) {
      return
    }
    setUpdatingPermissionMode(true)
    try {
      const updated = await setAgentPermissionMode({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        permissionMode: nextMode,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      setPermissionModeOverride(normalizePermissionMode(updated.permissionMode))
      toast.success(`已切换为 ${permissionShortLabel(normalizePermissionMode(updated.permissionMode))}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "权限模式切换失败")
    } finally {
      setUpdatingPermissionMode(false)
    }
  }

  function onCycleThinkingMode() {
    setThinkingMode((current) => {
      if (current === "off") {
        return "auto"
      }
      if (current === "auto") {
        return "on"
      }
      return "off"
    })
  }

  return (
    <section className="flex h-full min-h-0 flex-col border-r bg-card">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">Agent Dialog</div>
            <div className="text-xs text-muted-foreground">{connectionText(runtimeState.connectionState)}</div>
          </div>
        </div>
        <Badge variant={runtimeState.connectionState === "connected" ? "secondary" : "outline"}>
          {processText(runtimeState.processState)}
        </Badge>
      </div>

      {runtimeState.takeoverMessage ? (
        <Alert variant="destructive" className="m-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>浏览器连接已中断</AlertTitle>
          <AlertDescription>{runtimeState.takeoverMessage}</AlertDescription>
        </Alert>
      ) : null}

      {runtimeState.errorMessage ? (
        <Alert className="m-4">
          <Terminal className="size-4" />
          <AlertTitle>运行事件提示</AlertTitle>
          <AlertDescription>{runtimeState.errorMessage}</AlertDescription>
        </Alert>
      ) : null}

      <div ref={scrollHostRef} className="min-h-0 flex-1">
        <ScrollArea className="min-h-0 h-full">
          <div className="flex flex-col gap-3 p-4">
          {connecting ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              正在创建或恢复项目运行环境
            </div>
          ) : null}

          {runtimeState.renderItems.length === 0 && !connecting ? (
            <div className="rounded-lg border border-dashed bg-muted p-4 text-sm text-muted-foreground">
              连接成功后，在下方输入需求。消息会直接发送到 sandbox 内的 agent-dialog。
            </div>
          ) : null}

          {runtimeState.renderItems.length > 0 ? <AgentMessageList items={runtimeState.renderItems} /> : null}

          {runtimeState.pendingApprovals.length > 0 ? (
            <>
              <Separator />
              <div className="flex flex-col gap-2">
                {runtimeState.pendingApprovals.map((approval) => (
                  <Alert key={approval.id}>
                    <CircleStop className="size-4" />
                    <AlertTitle>{approval.title}</AlertTitle>
                    {approval.body ? <AlertDescription>{approval.body}</AlertDescription> : null}
                    <div className="mt-3 flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void onResolveApproval(approval.id, "approved")}
                        disabled={resolvingApprovalId === approval.id}
                      >
                        <Check data-icon="inline-start" />
                        允许
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void onResolveApproval(approval.id, "denied")}
                        disabled={resolvingApprovalId === approval.id}
                      >
                        <X data-icon="inline-start" />
                        拒绝
                      </Button>
                    </div>
                  </Alert>
                ))}
              </div>
            </>
          ) : null}

          {runtimeState.deferredMessages.length > 0 ? (
            <div className="rounded-lg border bg-muted p-3 text-xs text-muted-foreground">
              已排队 {runtimeState.deferredMessages.length} 条后续消息
            </div>
          ) : null}

          {runtimeState.connectionState === "connected" && runtimeState.processState !== "idle" ? (
            <div className="agent-runtime-hint" aria-live="polite">
              <span className="agent-runtime-hint__dot" />
              {runtimeState.processState === "running"
                ? RUMINATING_HINTS[runtimeHintIndex]
                : runtimeState.processState === "waiting_approval"
                  ? "Waiting for approval..."
                  : runtimeState.processState === "interrupting"
                    ? "Interrupting..."
                    : "Task running..."}
            </div>
          ) : null}
          </div>
        </ScrollArea>
      </div>

      <form onSubmit={onSubmit} className="border-t p-3">
        <div className="flex flex-col gap-2">
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              composerUnavailable
                ? "等待 agent-dialog 连接"
                : isRunning
                  ? "加入一条排队消息..."
                  : "发送一条消息以恢复会话..."
            }
            disabled={composerUnavailable}
            className="max-h-40 min-h-24 resize-none"
          />

          <div ref={toolbarRef} className="relative">
            {showSlashMenu ? (
              <div className="absolute bottom-full left-0 z-30 mb-2 w-80 rounded-lg border bg-popover p-3 shadow-lg">
                <div className="text-xs font-medium text-muted-foreground">工具与运行配置</div>
                <div className="mt-2 grid grid-cols-1 gap-2">
                  <div className="space-y-1">
                    <div className="text-[11px] uppercase text-muted-foreground">模型</div>
                    <Select value={modelValue} onValueChange={setSelectedModelOverride}>
                      <SelectTrigger aria-label="模型选择" size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {modelOptions.map((model) => (
                            <SelectItem key={model} value={model}>
                              {model}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] uppercase text-muted-foreground">权限模式</div>
                    <Select value={permissionMode} onValueChange={(value) => void onPermissionModeChange(value)}>
                      <SelectTrigger aria-label="权限模式" size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="default">修改前先询问</SelectItem>
                          <SelectItem value="acceptEdits">Edit automatically</SelectItem>
                          <SelectItem value="plan">计划模式</SelectItem>
                          <SelectItem value="bypassPermissions">绕过权限</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>

                  {slashCommands.length > 0 ? (
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase text-muted-foreground">Slash 命令</div>
                      <div className="flex flex-wrap gap-1.5">
                        {slashCommands.map((command) => (
                          <Button
                            key={command}
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => onSelectSlashCommand(command)}
                          >
                            {command}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <Select value={permissionMode} onValueChange={(value) => void onPermissionModeChange(value)}>
                  <SelectTrigger aria-label="权限模式快捷切换" size="sm" className="max-w-44">
                    <SelectValue>{permissionShortLabel(permissionMode)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="default">修改前先询问</SelectItem>
                      <SelectItem value="acceptEdits">Edit automatically</SelectItem>
                      <SelectItem value="plan">计划模式</SelectItem>
                      <SelectItem value="bypassPermissions">绕过权限</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="附件上传"
                  onClick={() => toast.message("附件上传将在下一步接入")}
                >
                  <Paperclip />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="思考模式"
                  onClick={onCycleThinkingMode}
                  title={thinkingLabel(thinkingMode)}
                >
                  <Clock3 />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="语音输入"
                  onClick={() => toast.message("语音输入将在下一步接入")}
                >
                  <Mic />
                </Button>
                {slashCommands.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    aria-label="工具与 slash 命令"
                    onClick={() => {
                      setShowSlashMenu((open) => !open)
                    }}
                  >
                    <Slash />
                  </Button>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <ContextUsageInline contextUsage={contextUsage} />
                {showStopButton ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-lg"
                    aria-label="中断运行"
                    onClick={onInterrupt}
                    disabled={interrupting}
                  >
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
          </div>
        </div>
      </form>
    </section>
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

function connectionText(state: SessionRuntimeState["connectionState"]) {
  const mapping: Record<SessionRuntimeState["connectionState"], string> = {
    connecting: "等待连接",
    connected: "已连接",
    reconnecting: "重连中",
    closed: "已关闭",
  }
  return mapping[state]
}

function processText(state: SessionRuntimeState["processState"]) {
  const mapping: Record<SessionRuntimeState["processState"], string> = {
    idle: "idle",
    running: "running",
    waiting_approval: "approval",
    interrupting: "interrupting",
    failed: "failed",
    terminated: "terminated",
  }
  return mapping[state]
}

function thinkingLabel(mode: "off" | "auto" | "on") {
  const mapping: Record<"off" | "auto" | "on", string> = {
    off: "Thinking: off",
    auto: "Thinking: auto",
    on: "Thinking: on",
  }
  return mapping[mode]
}

function modelFallback(sessionView?: ProjectSessionView) {
  if (!sessionView) {
    return "default"
  }
  return "default"
}

function getModelOptions(sessionView: ProjectSessionView | undefined, availableModels: string[]) {
  if (availableModels.length > 0) {
    return availableModels
  }
  if (sessionView?.project.provider === "claude") {
    return ["default", "sonnet", "opus"]
  }
  return ["default", "gpt-5.5", "gpt-5.4", "gpt-5.4-mini"]
}

function normalizePermissionMode(
  value: string | undefined | null,
): "default" | "acceptEdits" | "plan" | "bypassPermissions" {
  if (value === "default" || value === "acceptEdits" || value === "plan" || value === "bypassPermissions") {
    return value
  }
  return "acceptEdits"
}

function permissionShortLabel(value: PermissionModeValue) {
  const mapping: Record<PermissionModeValue, string> = {
    default: "修改前先询问",
    acceptEdits: "Edit automatically",
    plan: "计划模式",
    bypassPermissions: "绕过权限",
  }
  return mapping[value]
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

function getScrollViewport(host: HTMLDivElement | null): HTMLDivElement | null {
  if (!host) {
    return null
  }
  const viewport = host.querySelector("[data-slot='scroll-area-viewport']")
  if (viewport instanceof HTMLDivElement) {
    return viewport
  }
  return null
}

function isNearBottom(viewport: HTMLDivElement) {
  const gap = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
  return gap <= 64
}

function estimateContextUsage(runtimeState: SessionRuntimeState): SessionRuntimeState["contextUsage"] {
  const content = runtimeState.renderItems
    .map((item) => {
      if (item.type === "text" || item.type === "thinking" || item.type === "system") {
        return item.text
      }
      if (item.type === "tool_result") {
        return item.output ?? ""
      }
      if (item.type === "tool_call") {
        return `${item.name}\n${safeJson(item.input)}`
      }
      return ""
    })
    .join("\n")

  const usedTokens = Math.max(0, Math.ceil(content.length / 2))
  const totalTokens = inferContextWindow(runtimeState.model)
  const remainingTokens = Math.max(0, totalTokens - usedTokens)
  const remainingPercent = clampPercent((remainingTokens / totalTokens) * 100)

  return {
    usedTokens,
    totalTokens,
    remainingTokens,
    remainingPercent,
    source: "estimated",
  }
}

function inferContextWindow(model: string | undefined) {
  if (!model) {
    return 128_000
  }
  const normalized = model.toLowerCase()
  if (normalized.includes("claude")) {
    return 200_000
  }
  if (normalized.includes("gpt")) {
    return 128_000
  }
  return 128_000
}

function safeJson(value: unknown) {
  if (value === undefined) {
    return ""
  }
  try {
    return JSON.stringify(value)
  } catch {
    return ""
  }
}

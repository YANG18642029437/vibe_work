import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react"
import {
  Brain,
  Check,
  CircleStop,
  Clock3,
  History,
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
import { interruptAgentRun, resolveApproval, sendAgentMessage } from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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

export function AgentDialogPanel({ sessionView, runtimeState, connecting }: AgentDialogPanelProps) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [interrupting, setInterrupting] = useState(false)
  const [resolvingApprovalId, setResolvingApprovalId] = useState<string | null>(null)
  const [showSlashMenu, setShowSlashMenu] = useState(false)
  const [showHistoryMenu, setShowHistoryMenu] = useState(false)
  const [permissionModeOverride, setPermissionModeOverride] = useState<PermissionModeValue | undefined>(undefined)
  const [selectedModelOverride, setSelectedModelOverride] = useState<string | undefined>(undefined)
  const contextUsage = runtimeState.contextUsage
  const permissionMode =
    permissionModeOverride ?? normalizePermissionMode(runtimeState.permissionMode ?? sessionView?.runtimeDefaults.permissionMode)
  const modelValue = selectedModelOverride ?? runtimeState.model ?? sessionView?.runtimeDefaults.model ?? modelFallback(sessionView)
  const modelOptions = getModelOptions(sessionView, runtimeState.availableModels)
  const toolbarRef = useRef<HTMLDivElement>(null)

  const historyInputs = useMemo(() => {
    const seen = new Set<string>()
    const latest: string[] = []
    for (let index = runtimeState.messages.length - 1; index >= 0; index -= 1) {
      const message = runtimeState.messages[index]
      if (!message || message.role !== "user") {
        continue
      }
      const value = message.text.trim()
      if (!value || seen.has(value)) {
        continue
      }
      seen.add(value)
      latest.push(value)
      if (latest.length >= 8) {
        break
      }
    }
    return latest
  }, [runtimeState.messages])

  const slashCommands = useMemo(() => {
    if (!sessionView?.capabilities.supportsSlashTools) {
      return [] as string[]
    }
    return ["/model", "/permission", "/context", "/help"]
  }, [sessionView?.capabilities.supportsSlashTools])

  useEffect(() => {
    if (!showSlashMenu && !showHistoryMenu) {
      return
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) {
        setShowSlashMenu(false)
        setShowHistoryMenu(false)
      }
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSlashMenu(false)
        setShowHistoryMenu(false)
      }
    }
    window.addEventListener("mousedown", onPointerDown)
    window.addEventListener("keydown", onEscape)
    return () => {
      window.removeEventListener("mousedown", onPointerDown)
      window.removeEventListener("keydown", onEscape)
    }
  }, [showSlashMenu, showHistoryMenu])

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
  const showStopButton = canInterrupt && !hasMessageToSend

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const message = text.trim()
    if (!message || !sessionView) {
      return
    }

    setSending(true)
    try {
      await sendAgentMessage({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        message: {
          input: {
            text: message,
            attachments: [],
          },
          overrides: {
            model: modelValue,
            permissionMode,
            thinkingEnabled: sessionView.runtimeDefaults.thinkingEnabled,
          },
          client: {
            browserClientId: sessionView.browserLease.browserClientId,
          },
        },
      })
      setText("")
      setShowHistoryMenu(false)
      setShowSlashMenu(false)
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
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  }

  function onSelectHistoryMessage(value: string) {
    setText(value)
    setShowHistoryMenu(false)
  }

  function onSelectSlashCommand(command: string) {
    const trimmed = text.trimEnd()
    setText(trimmed ? `${trimmed} ${command} ` : `${command} `)
    setShowSlashMenu(false)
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

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-3 p-4">
          {connecting ? (
            <div className="flex items-center gap-2 rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              正在创建或恢复项目运行环境
            </div>
          ) : null}

          {runtimeState.waitingForAssistant ? (
            <div className="flex items-start gap-3 rounded-lg border bg-muted/60 p-3 text-sm">
              <Brain className="mt-0.5 size-4 animate-pulse text-muted-foreground" />
              <div>
                <div className="font-medium">正在思考</div>
                <div className="mt-1 text-muted-foreground">Agent 已接收任务，正在分析上下文和工作区。</div>
              </div>
            </div>
          ) : null}

          {runtimeState.reasoningBlocks.map((block) => (
            <details key={block.id} className="rounded-lg border bg-background p-3 text-sm" open={block.streaming}>
              <summary className="cursor-pointer text-muted-foreground italic">
                • {block.streaming ? "Ruminating..." : "思考过程"}
              </summary>
              <p className="mt-2 whitespace-pre-wrap leading-6 text-muted-foreground">{block.text}</p>
            </details>
          ))}

          {runtimeState.messages.length === 0 && !connecting ? (
            <div className="rounded-lg border border-dashed bg-muted p-4 text-sm text-muted-foreground">
              连接成功后，在下方输入需求。消息会直接发送到 sandbox 内的 agent-dialog。
            </div>
          ) : null}

          {runtimeState.messages.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "user"
                  ? "ml-8 rounded-lg bg-primary p-3 text-primary-foreground"
                  : "mr-8 rounded-lg border bg-background p-3"
              }
            >
              <div className="mb-1 text-xs opacity-70">{message.role === "user" ? "你" : "Agent"}</div>
              <p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p>
            </div>
          ))}

          {runtimeState.tools.length > 0 ? (
            <>
              <Separator />
              <div className="flex flex-col gap-2">
                {runtimeState.tools.map((tool) => (
                  <div key={tool.id} className="rounded-lg border bg-muted p-3 text-xs">
                    <div className="font-medium">{tool.name}</div>
                    <div className="mt-1 text-muted-foreground">{tool.status}</div>
                    {tool.output ? <pre className="mt-2 whitespace-pre-wrap">{tool.output}</pre> : null}
                  </div>
                ))}
              </div>
            </>
          ) : null}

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
        </div>
      </ScrollArea>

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
            {showHistoryMenu ? (
              <div className="absolute bottom-full left-0 z-30 mb-2 w-72 rounded-lg border bg-popover p-2 shadow-lg">
                <div className="mb-2 px-2 text-xs font-medium text-muted-foreground">历史消息</div>
                {historyInputs.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">暂无历史消息</div>
                ) : (
                  <div className="flex max-h-48 flex-col overflow-auto">
                    {historyInputs.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className="rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                        onClick={() => onSelectHistoryMessage(item)}
                      >
                        <span className="line-clamp-2">{item}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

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
                    <Select
                      value={permissionMode}
                      onValueChange={(value) => setPermissionModeOverride(normalizePermissionMode(value))}
                    >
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
                <Select value={permissionMode} onValueChange={(value) => setPermissionModeOverride(normalizePermissionMode(value))}>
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

                <Button type="button" variant="outline" size="icon-sm" disabled aria-label="附件上传（待实现）">
                  <Paperclip />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="历史消息"
                  disabled={historyInputs.length === 0}
                  onClick={() => {
                    setShowHistoryMenu((open) => !open)
                    setShowSlashMenu(false)
                  }}
                >
                  <History />
                </Button>
                <Button type="button" variant="outline" size="icon-sm" disabled aria-label="语音输入（待实现）">
                  <Mic />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="工具与 slash 命令"
                  onClick={() => {
                    setShowSlashMenu((open) => !open)
                    setShowHistoryMenu(false)
                  }}
                >
                  <Slash />
                </Button>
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
                ) : (
                  <Button type="submit" size="icon-lg" disabled={sendDisabled || !hasMessageToSend} aria-label="发送消息">
                    {sending ? <Loader2 className="animate-spin" /> : <Send />}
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
  if (!contextUsage) {
    return (
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock3 />
        unknown
      </div>
    )
  }

  const usedPercent = clampPercent(100 - (contextUsage.remainingPercent ?? 100))
  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground" title={formatRemaining(contextUsage.remainingPercent)}>
      <span className="relative inline-flex size-4 items-center justify-center rounded-full border border-muted-foreground/30">
        <span
          className={cn(
            "absolute inset-0 rounded-full border-2 border-transparent border-t-current",
            usedPercent >= 90 ? "text-destructive" : usedPercent >= 75 ? "text-primary/70" : "text-muted-foreground",
          )}
          style={{ transform: `rotate(${Math.round((usedPercent / 100) * 360)}deg)` }}
        />
      </span>
      {formatRemaining(contextUsage.remainingPercent)}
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

function formatRemaining(remainingPercent: number | undefined) {
  if (remainingPercent === undefined || Number.isNaN(remainingPercent)) {
    return "unknown"
  }
  return `${clampPercent(remainingPercent)}% remaining`
}

function clampPercent(value: number) {
  return Math.min(100, Math.max(0, Math.round(value)))
}

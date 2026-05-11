import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  CircleStop,
  Loader2,
  Terminal,
  TriangleAlert,
  X,
} from "lucide-react"
import { toast } from "sonner"
import {
  cancelQueuedRun,
  getProcessQueue,
  interruptAgentRun,
  resolveApproval,
  sendAgentMessage,
  setAgentModel,
  setAgentPermissionMode,
  uploadSessionFiles,
  type ProviderCapabilities,
  type UploadedFile,
} from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AttachmentChipList } from "@/components/chat/attachment-chip-list"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AgentMessageList } from "@/components/chat/message-list"
import { MessageInputToolbar } from "@/components/chat/message-input-toolbar"
import { normalizePermissionMode, permissionShortLabel, type PermissionModeValue } from "@/components/chat/permission-mode"
import { ProcessQueuePanel } from "@/components/chat/process-queue-panel"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

interface AgentDialogPanelProps {
  sessionView?: ProjectSessionView
  runtimeState: SessionRuntimeState
  connecting: boolean
  providerCapabilities?: ProviderCapabilities
}

const RUMINATING_HINTS = [
  "Ruminating...",
  "整理上下文中...",
  "检索和归纳信息中...",
  "构建可执行答案中...",
]

export function AgentDialogPanel({ sessionView, runtimeState, connecting, providerCapabilities }: AgentDialogPanelProps) {
  const queryClient = useQueryClient()
  const [text, setText] = useState("")
  const [attachments, setAttachments] = useState<UploadedFile[]>([])
  const [sending, setSending] = useState(false)
  const [uploadingAttachments, setUploadingAttachments] = useState(false)
  const [interrupting, setInterrupting] = useState(false)
  const [updatingPermissionMode, setUpdatingPermissionMode] = useState(false)
  const [updatingModel, setUpdatingModel] = useState(false)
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
  const supportsApproval = providerCapabilities?.approval ?? sessionView?.capabilities.supportsApproval ?? true
  const supportsAttachments = providerCapabilities?.attachments ?? sessionView?.capabilities.supportsAttachments ?? true
  const supportsDynamicModel = providerCapabilities?.dynamicModel ?? true
  const supportsInterrupt = providerCapabilities?.interrupt ?? sessionView?.capabilities.supportsInterrupt ?? true
  const supportsThinking = providerCapabilities?.thinking ?? sessionView?.capabilities.supportsReasoning ?? true
  const supportsSlashCommands = providerCapabilities?.slashCommands ?? sessionView?.capabilities.supportsSlashTools ?? false
  const fileInputRef = useRef<HTMLInputElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const scrollHostRef = useRef<HTMLDivElement>(null)
  const shouldStickToBottomRef = useRef(true)
  const queueQueryKey = [
    "agent-dialog-queue",
    sessionView?.sandbox.agentDialogPublicBaseUrl ?? "missing",
    sessionView?.session.agentDialogSessionId ?? "missing",
  ] as const
  const {
    data: processQueue,
    refetch: refetchProcessQueue,
  } = useQuery({
    queryKey: queueQueryKey,
    enabled: Boolean(sessionView && runtimeState.connectionState === "connected"),
    queryFn: () =>
      getProcessQueue({
        agentDialogBaseUrl: sessionView!.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView!.session.agentDialogSessionId,
        accessToken: sessionView!.runtimeAccess.accessToken ?? undefined,
      }),
  })
  const cancelQueuedRunMutation = useMutation({
    mutationFn: (runId: string) => {
      if (!sessionView) {
        throw new Error("缺少会话")
      }
      return cancelQueuedRun({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        runId,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queueQueryKey })
    },
    onError: (error) => {
      toast.error(toRuntimeErrorMessage(error, "取消排队失败"))
    },
  })

  const slashCommands = useMemo(() => {
    if (runtimeState.slashCommands.length > 0) {
      return runtimeState.slashCommands
    }
    if (supportsSlashCommands) {
      return ["/model", "/permission", "/context", "/help"]
    }
    return [] as string[]
  }, [runtimeState.slashCommands, supportsSlashCommands])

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
    if (!sessionView || !runtimeState.queue.updatedAt) {
      return
    }
    void refetchProcessQueue()
  }, [refetchProcessQueue, runtimeState.queue.updatedAt, sessionView])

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
    runtimeState.processState === "interrupting" ||
    runtimeState.processState === "cancelling"
  const canInterrupt =
    !composerUnavailable &&
    isRunning &&
    supportsInterrupt &&
    runtimeState.connectionState === "connected"
  const sendDisabled = composerUnavailable || sending || uploadingAttachments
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
    const thinkingEnabled = supportsThinking && thinkingMode !== "off"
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
            attachments,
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
      setAttachments([])
      setShowSlashMenu(false)
      if (queued || (result.queuedPosition ?? 0) > 0) {
        toast.message(`已加入队列（位置 ${result.queuedPosition ?? 1}）`)
      }
    } catch (error) {
      toast.error(toRuntimeErrorMessage(error, "消息发送失败"))
    } finally {
      setSending(false)
    }
  }

  async function onAttachmentFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length === 0 || !sessionView) {
      return
    }
    setUploadingAttachments(true)
    try {
      const result = await uploadSessionFiles({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
        files,
      })
      setAttachments((current) => [...current, ...result.uploads])
    } catch (error) {
      toast.error(toRuntimeErrorMessage(error, "附件上传失败"))
    } finally {
      setUploadingAttachments(false)
    }
  }

  function removeAttachment(uploadId: string) {
    setAttachments((current) => current.filter((attachment) => attachment.uploadId !== uploadId))
  }

  async function onResolveApproval(
    approvalId: string,
    decision: "approved" | "denied" | "approve_accept_edits",
  ) {
    if (!sessionView) {
      return
    }
    setResolvingApprovalId(approvalId)
    try {
      const resolved = await resolveApproval({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        approvalId,
        decision,
        browserClientId: sessionView.browserLease.browserClientId,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      if (resolved.permissionMode) {
        setPermissionModeOverride(normalizePermissionMode(resolved.permissionMode))
      }
      if (decision === "approve_accept_edits") {
        toast.success("已批准，并切换为自动编辑")
        return
      }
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

  function onCancelQueuedRun(runId: string) {
    cancelQueuedRunMutation.mutate(runId)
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

  async function onModelChange(value: string) {
    if (!sessionView || value === modelValue) {
      setSelectedModelOverride(value)
      return
    }
    const previous = modelValue
    setSelectedModelOverride(value)
    setUpdatingModel(true)
    try {
      const updated = await setAgentModel({
        agentDialogBaseUrl: sessionView.sandbox.agentDialogPublicBaseUrl,
        agentDialogSessionId: sessionView.session.agentDialogSessionId,
        model: value,
        accessToken: sessionView.runtimeAccess.accessToken ?? undefined,
      })
      setSelectedModelOverride(updated.model)
      toast.success(`已切换模型：${updated.model}`)
    } catch (error) {
      setSelectedModelOverride(previous)
      toast.error(toRuntimeErrorMessage(error, "模型切换失败"))
    } finally {
      setUpdatingModel(false)
    }
  }

  function onCycleThinkingMode() {
    if (!supportsThinking) {
      return
    }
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
            <div className="assistant-turn">
              {runtimeState.pendingApprovals.map((approval) => (
                <Alert key={approval.id} className="approval-card timeline-item">
                  <CircleStop className="size-4" />
                  <AlertTitle>{approval.title}</AlertTitle>
                  {approval.body ? <AlertDescription className="col-start-2">{approval.body}</AlertDescription> : null}
                  {supportsApproval ? (
                    <div className="col-start-2 mt-3 flex flex-wrap items-center gap-2">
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
                      {permissionMode === "default" || permissionMode === "plan" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void onResolveApproval(approval.id, "approve_accept_edits")}
                          disabled={resolvingApprovalId === approval.id}
                        >
                          批准并改为自动编辑
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </Alert>
              ))}
            </div>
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
                    : runtimeState.processState === "cancelling"
                      ? "Cancelling..."
                      : "Task running..."}
            </div>
          ) : null}
          </div>
        </ScrollArea>
      </div>

      <ProcessQueuePanel
        queue={processQueue ?? null}
        updatingRunId={cancelQueuedRunMutation.isPending ? (cancelQueuedRunMutation.variables ?? null) : null}
        onCancelQueuedRun={onCancelQueuedRun}
      />

      <form onSubmit={onSubmit} className="border-t p-3">
        <div className="flex flex-col gap-2">
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            aria-label="选择附件"
            multiple
            onChange={onAttachmentFilesSelected}
          />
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
            <AttachmentChipList attachments={attachments} onRemove={removeAttachment} />
            {showSlashMenu ? (
              <div className="absolute bottom-full left-0 z-30 mb-2 w-80 rounded-lg border bg-popover p-3 shadow-lg">
                <div className="text-xs font-medium text-muted-foreground">工具与运行配置</div>
                <div className="mt-2 grid grid-cols-1 gap-2">
                  <div className="space-y-1">
                    <div className="text-[11px] uppercase text-muted-foreground">模型</div>
                    <Select
                      value={modelValue}
                      onValueChange={(value) => void onModelChange(value)}
                      disabled={updatingModel || !supportsDynamicModel}
                    >
                      <SelectTrigger aria-label="模型选择" size="sm" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {modelOptions.map((model) => (
                            <SelectItem key={model} value={model} disabled={updatingModel || !supportsDynamicModel}>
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
                          <SelectItem value="acceptEdits">自动编辑</SelectItem>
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

            <MessageInputToolbar
              permissionMode={permissionMode}
              updatingPermissionMode={updatingPermissionMode}
              onPermissionModeChange={(value) => void onPermissionModeChange(value)}
              showAttachmentButton={supportsAttachments}
              onAttachmentClick={() => fileInputRef.current?.click()}
              onCycleThinkingMode={onCycleThinkingMode}
              thinkingDisabled={!supportsThinking}
              thinkingLabel={thinkingLabel(thinkingMode)}
              onVoiceClick={() => toast.message("语音输入将在下一步接入")}
              slashCommands={slashCommands}
              showSlashMenu={showSlashMenu}
              onToggleSlashMenu={() => {
                setShowSlashMenu((open) => !open)
              }}
              contextUsage={contextUsage}
              showStopButton={showStopButton}
              canQueue={canQueue}
              showSendButton={showSendButton}
              interrupting={interrupting}
              sending={sending}
              sendDisabled={sendDisabled}
              hasMessageToSend={hasMessageToSend}
              onInterrupt={() => void onInterrupt()}
            />
          </div>
        </div>
      </form>
    </section>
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
    queued: "queued",
    running: "running",
    waiting_approval: "approval",
    interrupting: "interrupting",
    cancelling: "cancelling",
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

function toRuntimeErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof Error)) {
    return fallback
  }
  const raw = error.message.trim()
  if (!raw) {
    return fallback
  }
  const lower = raw.toLowerCase()
  if (lower.includes("incorrect api key") || lower.includes("invalid api key")) {
    return "网关鉴权失败：API Key 无效，请检查 VIBE_WORK_LLM_GATEWAY_API_KEY。"
  }
  if (lower.includes("unknown provider for model")) {
    return `模型路由失败：${raw}`
  }
  if (lower.includes("timeout") || lower.includes("timed out") || lower.includes("504")) {
    return "上游网关请求超时，请稍后重试或检查 CLIProxy 状态。"
  }
  return raw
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

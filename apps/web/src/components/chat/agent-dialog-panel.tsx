import { useState, type FormEvent, type KeyboardEvent } from "react"
import { Brain, CircleStop, Clock3, Loader2, Paperclip, Send, Slash, Terminal, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { sendAgentMessage } from "@/lib/api/agent-dialog-client"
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
  const [permissionMode, setPermissionMode] = useState<PermissionModeValue>(
    normalizePermissionMode(runtimeState.permissionMode ?? sessionView?.runtimeDefaults.permissionMode),
  )
  const [selectedModel, setSelectedModel] = useState<string | undefined>(
    runtimeState.model ?? sessionView?.runtimeDefaults.model,
  )
  const contextUsage = runtimeState.contextUsage
  const modelValue = selectedModel ?? runtimeState.model ?? modelFallback(sessionView)
  const modelOptions = getModelOptions(sessionView, runtimeState.availableModels)
  const disabled =
    connecting ||
    sending ||
    !sessionView ||
    runtimeState.composerDisabled ||
    runtimeState.connectionState !== "connected"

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
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "消息发送失败")
    } finally {
      setSending(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) {
      return
    }
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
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
              <summary className="cursor-pointer font-medium text-muted-foreground">
                {block.streaming ? "Ruminating..." : "思考过程"}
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
              className={message.role === "user" ? "ml-8 rounded-lg bg-primary p-3 text-primary-foreground" : "mr-8 rounded-lg border bg-background p-3"}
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
            placeholder={disabled ? "等待 agent-dialog 连接" : "输入你的需求"}
            disabled={disabled}
            className="max-h-40 min-h-24 resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Select value={permissionMode} onValueChange={(value) => setPermissionMode(normalizePermissionMode(value))}>
                <SelectTrigger aria-label="权限模式" size="sm" className="max-w-44">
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
              <Button type="button" variant="outline" size="icon-sm" disabled aria-label="附件上传">
                <Paperclip />
              </Button>
              <Select value={modelValue} onValueChange={setSelectedModel}>
                <SelectTrigger aria-label="模型选择" size="sm" className="max-w-36">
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
              <Button type="button" variant="outline" size="icon-sm" aria-label="工具">
                <Slash />
              </Button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ContextUsageInline contextUsage={contextUsage} />
              <Button type="submit" size="icon-lg" disabled={disabled || text.trim().length === 0} aria-label="发送消息">
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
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
    in_turn: "running",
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

function formatRemaining(percent?: number) {
  if (typeof percent !== "number") {
    return "unknown"
  }
  return `${clampPercent(percent)}% remaining`
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function normalizePermissionMode(value: string | undefined): PermissionModeValue {
  if (value === "default" || value === "acceptEdits" || value === "plan" || value === "bypassPermissions") {
    return value
  }
  return "acceptEdits"
}

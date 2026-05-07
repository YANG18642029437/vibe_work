import { useState, type FormEvent } from "react"
import { Loader2, Send, Terminal, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { sendAgentMessage } from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"

interface AgentDialogPanelProps {
  sessionView?: ProjectSessionView
  runtimeState: SessionRuntimeState
  connecting: boolean
}

export function AgentDialogPanel({ sessionView, runtimeState, connecting }: AgentDialogPanelProps) {
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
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
        text: message,
      })
      setText("")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "消息发送失败")
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="flex h-full min-h-0 flex-col border-r bg-card">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">Agent Dialog</div>
          <div className="text-xs text-muted-foreground">{connectionText(runtimeState.connectionState)}</div>
        </div>
        <Badge variant={runtimeState.connectionState === "connected" ? "secondary" : "outline"}>
          {runtimeState.processState}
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
        </div>
      </ScrollArea>

      <form onSubmit={onSubmit} className="border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={disabled ? "等待 agent-dialog 连接" : "输入你的需求"}
            disabled={disabled}
            className="max-h-40 min-h-20 resize-none"
          />
          <Button type="submit" size="icon-lg" disabled={disabled || text.trim().length === 0} aria-label="发送消息">
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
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

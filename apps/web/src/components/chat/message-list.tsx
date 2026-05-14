import { memo, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"
import type { RenderItem } from "@/lib/agent-events/event-types"
import { createRandomId } from "@/lib/random-id"

interface MessageListProps {
  items: RenderItem[]
}

type DisplayItem =
  | { type: "user_prompt"; id: string; text: string }
  | { type: "system"; id: string; text: string; level?: "info" | "warning" | "error" }
  | {
      type: "assistant_text"
      id: string
      text: string
      streaming?: boolean
    }
  | {
      type: "thinking"
      id: string
      text: string
      streaming?: boolean
    }
  | {
      type: "tool_call"
      id: string
      name: string
      input?: unknown
      status: "running" | "completed"
      output?: string
    }
  | { type: "unknown"; id: string; eventType: string; rawPayload: unknown }

type DisplayGroup =
  | { kind: "single"; item: Exclude<DisplayItem, { type: "assistant_text" | "thinking" | "tool_call" }> }
  | { kind: "assistant_turn"; id: string; items: Array<Extract<DisplayItem, { type: "assistant_text" | "thinking" | "tool_call" }>> }

export const AgentMessageList = memo(function AgentMessageList({ items }: MessageListProps) {
  const normalizedItems = useMemo(() => normalizeItems(items), [items])
  const groups = useMemo(() => groupItems(normalizedItems), [normalizedItems])
  const [thinkingExpanded, setThinkingExpanded] = useState(false)
  const [toolExpansionOverrides, setToolExpansionOverrides] = useState<Record<string, boolean>>({})
  const expandedTools = useMemo(() => {
    const next: Record<string, boolean> = {}
    for (const item of normalizedItems) {
      if (item.type !== "tool_call") {
        continue
      }
      next[item.id] = toolExpansionOverrides[item.id] ?? (item.status === "running")
    }
    return next
  }, [normalizedItems, toolExpansionOverrides])

  const toggleTool = (id: string) => {
    setToolExpansionOverrides((current) => ({ ...current, [id]: !(expandedTools[id] ?? false) }))
  }

  return (
    <div className="agent-message-list">
      {groups.map((group) => {
        if (group.kind === "single") {
          return <SingleItem key={group.item.id} item={group.item} />
        }
        return (
          <div key={group.id} className="assistant-turn">
            {group.items.map((item) => (
              <AssistantTurnItem
                key={item.id}
                item={item}
                thinkingExpanded={thinkingExpanded}
                onToggleThinking={() => setThinkingExpanded((current) => !current)}
                toolExpanded={item.type === "tool_call" ? expandedTools[item.id] ?? false : false}
                onToggleTool={toggleTool}
              />
            ))}
          </div>
        )
      })}
    </div>
  )
})

function SingleItem({ item }: { item: Exclude<DisplayItem, { type: "assistant_text" | "thinking" | "tool_call" }> }) {
  if (item.type === "user_prompt") {
    return (
      <div className="message-user-prompt">
        <div className="text-xs opacity-70">你</div>
        <div className="mt-1 whitespace-pre-wrap">{item.text}</div>
      </div>
    )
  }

  if (item.type === "system") {
    return <div className={`system-message system-message-${item.level ?? "info"}`}>{item.text}</div>
  }

  return (
    <details className="system-message">
      <summary className="cursor-pointer text-xs text-muted-foreground">未知事件：{item.eventType}</summary>
      <pre className="mt-2 whitespace-pre-wrap text-xs">{JSON.stringify(item.rawPayload, null, 2)}</pre>
    </details>
  )
}

function AssistantTurnItem({
  item,
  thinkingExpanded,
  onToggleThinking,
  toolExpanded,
  onToggleTool,
}: {
  item: Extract<DisplayItem, { type: "assistant_text" | "thinking" | "tool_call" }>
  thinkingExpanded: boolean
  onToggleThinking: () => void
  toolExpanded: boolean
  onToggleTool: (id: string) => void
}) {
  if (item.type === "assistant_text") {
    return (
      <div className={`text-block timeline-item ${item.streaming ? "streaming" : ""}`}>
        <div className="mb-2 text-xs text-muted-foreground">Agent</div>
        <MarkdownContent text={item.text} />
      </div>
    )
  }

  if (item.type === "thinking") {
    return (
      <details
        className={`thinking-block collapsible timeline-item ${item.streaming && !thinkingExpanded ? "thinking-streaming-collapsed" : ""}`}
        open={thinkingExpanded}
        onToggle={(event) => {
          if (event.currentTarget.open !== thinkingExpanded) {
            onToggleThinking()
          }
        }}
      >
        <summary className="collapsible__summary">
          <span>{item.streaming ? "Thinking..." : "Thinking"}</span>
          <span className="collapsible__icon">▸</span>
        </summary>
        <div className="collapsible__content">
          <div className="text-content">{item.text}</div>
        </div>
      </details>
    )
  }

  return <ToolCallRow item={item} expanded={toolExpanded} onToggle={() => onToggleTool(item.id)} />
}

function ToolCallRow({
  item,
  expanded,
  onToggle,
}: {
  item: Extract<DisplayItem, { type: "tool_call" }>
  expanded: boolean
  onToggle: () => void
}) {
  const summary = summarizeToolInput(item.name, item.input)
  const hasOutput = !!item.output
  const statusClass = item.status === "running" ? "status-pending" : "status-complete"
  const canExpand = hasOutput || item.input !== undefined
  const statusText = item.status === "running" ? "running" : "done"
  const headerSummary = truncateSingleLine(summary, 72)

  return (
    <div className={`tool-row timeline-item ${expanded ? "expanded" : "collapsed"} ${statusClass}`}>
      <div
        className={`tool-row-header ${!canExpand ? "non-expandable" : ""}`}
        role={canExpand ? "button" : "presentation"}
        tabIndex={canExpand ? 0 : -1}
        onClick={() => {
          if (canExpand) {
            onToggle()
          }
        }}
        onKeyDown={(event) => {
          if (!canExpand) {
            return
          }
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onToggle()
          }
        }}
      >
        <span className="tool-status-chip">{statusText}</span>
        <span className="tool-name">{item.name}</span>
        <span className="tool-summary">{headerSummary}</span>
        {item.status === "running" ? <span className="tool-spinner">●</span> : null}
        {canExpand ? <span className="expand-chevron">{expanded ? "▾" : "▸"}</span> : null}
      </div>

      {hasOutput && !expanded ? (
        <button
          type="button"
          className="tool-row-collapsed-preview"
          onClick={onToggle}
          aria-label="查看工具输出详情"
        >
          <pre>{truncateOutput(item.output!, 200)}</pre>
        </button>
      ) : null}

      {expanded ? (
        <div className="tool-row-content">
          {item.input !== undefined ? (
            <div className="mb-2">
              <div className="mb-1 text-[11px] uppercase text-muted-foreground">Input</div>
              <pre className="tool-json">{JSON.stringify(item.input, null, 2)}</pre>
            </div>
          ) : null}
          {hasOutput ? (
            <div>
              <div className="mb-1 text-[11px] uppercase text-muted-foreground">Output</div>
              <pre className="tool-output">{item.output ?? ""}</pre>
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">暂无输出</div>
          )}
        </div>
      ) : null}
    </div>
  )
}

function MarkdownContent({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{
        pre({ children }) {
          return <pre className="agent-markdown-pre">{children}</pre>
        },
        code({ className, children, ...props }) {
          const inline = !className
          if (inline) {
            return (
              <code className="agent-markdown-inline-code" {...props}>
                {children}
              </code>
            )
          }
          return (
            <code className={className} {...props}>
              {children}
            </code>
          )
        },
      }}
    >
      {text}
    </ReactMarkdown>
  )
}

function normalizeItems(items: RenderItem[]): DisplayItem[] {
  const normalized: DisplayItem[] = []
  const toolCallById = new Map<string, number>()

  for (const item of items) {
    if (item.type === "text") {
      if (item.role === "user") {
        normalized.push({ type: "user_prompt", id: item.id, text: item.text })
      } else {
        normalized.push({
          type: "assistant_text",
          id: item.id,
          text: item.text,
          streaming: item.streaming,
        })
      }
      continue
    }

    if (item.type === "thinking") {
      normalized.push({
        type: "thinking",
        id: item.id,
        text: item.text,
        streaming: item.streaming,
      })
      continue
    }

    if (item.type === "tool_call") {
      toolCallById.set(item.toolCallId, normalized.length)
      normalized.push({
        type: "tool_call",
        id: item.id,
        name: item.name,
        input: item.input,
        status: item.status,
      })
      continue
    }

    if (item.type === "tool_result") {
      const existing = toolCallById.get(item.toolCallId)
      if (existing !== undefined) {
        const current = normalized[existing]
        if (current && current.type === "tool_call") {
          normalized[existing] = {
            ...current,
            status: "completed",
            output: item.output,
          }
          continue
        }
      }
      normalized.push({
        type: "tool_call",
        id: `tool-call-${item.toolCallId}-${item.id}`,
        name: item.name,
        status: "completed",
        output: item.output,
      })
      continue
    }

    if (item.type === "session_setup") {
      continue
    }

    if (item.type === "system") {
      normalized.push({
        type: "system",
        id: item.id,
        text: item.text,
        level: item.level,
      })
      continue
    }

    normalized.push({
      type: "unknown",
      id: item.id,
      eventType: item.eventType,
      rawPayload: item.rawPayload,
    })
  }

  return normalized
}

function groupItems(items: DisplayItem[]): DisplayGroup[] {
  const groups: DisplayGroup[] = []
  let assistantItems: Array<Extract<DisplayItem, { type: "assistant_text" | "thinking" | "tool_call" }>> = []

  const flushAssistantGroup = () => {
    if (assistantItems.length === 0) {
      return
    }
    groups.push({
      kind: "assistant_turn",
      id: `assistant-turn-${assistantItems[0]?.id ?? createRandomId()}`,
      items: assistantItems,
    })
    assistantItems = []
  }

  for (const item of items) {
    if (item.type === "assistant_text" || item.type === "thinking" || item.type === "tool_call") {
      assistantItems.push(item)
      continue
    }
    flushAssistantGroup()
    groups.push({
      kind: "single",
      item,
    })
  }
  flushAssistantGroup()
  return groups
}

function summarizeToolInput(name: string, input: unknown) {
  if (typeof input === "string" && input.trim().length > 0) {
    return input
  }
  if (input && typeof input === "object") {
    const value = input as Record<string, unknown>
    const command = value.cmd ?? value.command
    if (typeof command === "string" && command.trim().length > 0) {
      return command
    }
    const keys = Object.keys(value)
    if (keys.length > 0) {
      return `${name}(${keys.join(", ")})`
    }
  }
  return `${name}()`
}

function truncateOutput(output: string, max: number) {
  if (output.length <= max) {
    return output
  }
  return `${output.slice(0, max)}\n...`
}

function truncateSingleLine(value: string, max: number) {
  const compact = value.replace(/\s+/g, " ").trim()
  if (compact.length <= max) {
    return compact
  }
  return `${compact.slice(0, max)}...`
}

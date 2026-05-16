import hljs from "highlight.js"
import { cn } from "@/lib/utils"

interface DiffViewerProps {
  diff: string
  filePath?: string
  truncated?: boolean
  viewMode?: "unified" | "split"
}

interface ParsedDiffLine {
  kind: "context" | "add" | "delete" | "hunk"
  content: string
  oldLine?: number
  newLine?: number
}

interface SplitDiffRow {
  kind: "context" | "add" | "delete" | "hunk"
  oldLine?: number
  oldContent?: string
  newLine?: number
  newContent?: string
  hunk?: string
}

export function DiffViewer({ diff, filePath, truncated, viewMode = "unified" }: DiffViewerProps) {
  if (!diff.trim()) {
    return <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">当前文件没有可展示的 Git diff。</div>
  }

  const lines = parseUnifiedDiff(diff)
  const language = resolveHighlightLanguage(filePath)

  return (
    <div className="space-y-2">
      {truncated ? <div className="text-xs text-amber-500">Diff 已截断，仅展示前半部分。</div> : null}
      {viewMode === "split" ? (
        <SplitDiff rows={toSplitRows(lines)} language={language} />
      ) : (
        <UnifiedDiff lines={lines} language={language} />
      )}
    </div>
  )
}

function UnifiedDiff({ lines, language }: { lines: ParsedDiffLine[]; language: string }) {
  return (
    <div className="overflow-auto rounded-md border border-border bg-background font-mono text-xs leading-5">
      <div className="min-w-max">
        {lines.map((line, index) =>
          line.kind === "hunk" ? (
            <div key={`${index}:${line.content}`} className="grid grid-cols-[4rem_minmax(0,1fr)] bg-muted/35 text-muted-foreground">
              <div className="px-3 text-right"> </div>
              <div className="whitespace-pre px-3">{line.content}</div>
            </div>
          ) : (
            <div
              key={`${index}:${line.oldLine ?? ""}:${line.newLine ?? ""}`}
              className={cn(
                "grid grid-cols-[4rem_minmax(0,1fr)]",
                line.kind === "add" && "bg-emerald-500/15",
                line.kind === "delete" && "bg-red-500/15",
              )}
            >
              <div className="select-none border-r bg-muted/40 px-3 text-right text-muted-foreground">
                {line.newLine ?? line.oldLine ?? ""}
              </div>
              <div className="whitespace-pre px-3">
                <span className={cn("inline-block w-5", line.kind === "add" && "text-emerald-400", line.kind === "delete" && "text-red-400")}>
                  {line.kind === "add" ? "+" : line.kind === "delete" ? "-" : " "}
                </span>
                <HighlightedLine content={line.content} language={language} />
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function SplitDiff({ rows, language }: { rows: SplitDiffRow[]; language: string }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-background font-mono text-xs leading-5">
      <div className="min-w-0">
        {rows.map((row, index) =>
          row.kind === "hunk" ? (
            <div key={`${index}:${row.hunk}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)] bg-muted/35 text-muted-foreground">
              <div className="px-3 text-right"> </div>
              <div className="min-w-0 whitespace-pre-wrap break-words px-3 [overflow-wrap:anywhere]">{row.hunk}</div>
              <div className="px-3 text-right"> </div>
              <div className="min-w-0 whitespace-pre-wrap break-words px-3 [overflow-wrap:anywhere]">{row.hunk}</div>
            </div>
          ) : (
            <div key={`${index}:${row.oldLine ?? ""}:${row.newLine ?? ""}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)_3.5rem_minmax(0,1fr)]">
              <div className="select-none border-r bg-muted/40 px-3 text-right text-muted-foreground">{row.oldLine ?? ""}</div>
              <div className={cn("min-w-0 whitespace-pre-wrap break-words px-3 [overflow-wrap:anywhere]", row.kind === "delete" && "bg-red-500/15")}>
                {row.oldContent !== undefined ? <HighlightedLine content={row.oldContent} language={language} /> : null}
              </div>
              <div className="select-none border-x bg-muted/40 px-3 text-right text-muted-foreground">{row.newLine ?? ""}</div>
              <div className={cn("min-w-0 whitespace-pre-wrap break-words px-3 [overflow-wrap:anywhere]", row.kind === "add" && "bg-emerald-500/15")}>
                {row.kind === "add" ? <span className="mr-3 text-emerald-400">+</span> : null}
                {row.newContent !== undefined ? <HighlightedLine content={row.newContent} language={language} /> : null}
              </div>
            </div>
          ),
        )}
      </div>
    </div>
  )
}

function HighlightedLine({ content, language }: { content: string; language: string }) {
  const highlighted =
    language === "plaintext"
      ? escapeHtml(content)
      : hljs.highlight(content, { language, ignoreIllegals: true }).value
  return <span className="hljs bg-transparent p-0" dangerouslySetInnerHTML={{ __html: highlighted }} />
}

function parseUnifiedDiff(diff: string) {
  const lines: ParsedDiffLine[] = []
  let oldLine = 0
  let newLine = 0

  for (const rawLine of diff.split("\n")) {
    if (
      rawLine.startsWith("diff --git ") ||
      rawLine.startsWith("index ") ||
      rawLine.startsWith("--- ") ||
      rawLine.startsWith("+++ ") ||
      rawLine.startsWith("new file mode ") ||
      rawLine.startsWith("deleted file mode ")
    ) {
      continue
    }

    const hunk = rawLine.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
    if (hunk) {
      oldLine = Number(hunk[1])
      newLine = Number(hunk[2])
      lines.push({ kind: "hunk", content: rawLine })
      continue
    }

    if (rawLine.startsWith("\\ No newline")) {
      continue
    }

    if (rawLine.startsWith("+")) {
      lines.push({ kind: "add", content: rawLine.slice(1), newLine })
      newLine += 1
      continue
    }

    if (rawLine.startsWith("-")) {
      lines.push({ kind: "delete", content: rawLine.slice(1), oldLine })
      oldLine += 1
      continue
    }

    const content = rawLine.startsWith(" ") ? rawLine.slice(1) : rawLine
    lines.push({ kind: "context", content, oldLine, newLine })
    oldLine += 1
    newLine += 1
  }

  return lines
}

function toSplitRows(lines: ParsedDiffLine[]) {
  const rows: SplitDiffRow[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.kind === "hunk") {
      rows.push({ kind: "hunk", hunk: line.content })
      continue
    }
    if (line.kind === "context") {
      rows.push({
        kind: "context",
        oldLine: line.oldLine,
        oldContent: line.content,
        newLine: line.newLine,
        newContent: line.content,
      })
      continue
    }
    if (line.kind === "delete") {
      const next = lines[index + 1]
      if (next?.kind === "add") {
        rows.push({
          kind: "delete",
          oldLine: line.oldLine,
          oldContent: line.content,
          newLine: next.newLine,
          newContent: next.content,
        })
        index += 1
      } else {
        rows.push({ kind: "delete", oldLine: line.oldLine, oldContent: line.content })
      }
      continue
    }
    rows.push({ kind: "add", newLine: line.newLine, newContent: line.content })
  }
  return rows
}

function resolveHighlightLanguage(path?: string) {
  const extension = path?.split(".").pop()?.toLowerCase()
  const languageMap: Record<string, string> = {
    css: "css",
    html: "xml",
    js: "javascript",
    json: "json",
    jsx: "javascript",
    md: "markdown",
    ts: "typescript",
    tsx: "typescript",
    yaml: "yaml",
    yml: "yaml",
  }
  const language = extension ? languageMap[extension] : undefined
  return language && hljs.getLanguage(language) ? language : "plaintext"
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

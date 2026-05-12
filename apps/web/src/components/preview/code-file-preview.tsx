import hljs from "highlight.js"
import { Copy } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export function CodeFilePreview({
  content,
  language,
  truncated,
}: {
  content: string
  language?: string
  truncated?: boolean
}) {
  const normalizedLanguage = language && hljs.getLanguage(language) ? language : "plaintext"
  const highlighted =
    normalizedLanguage === "plaintext"
      ? escapeHtml(content)
      : hljs.highlight(content, { language: normalizedLanguage, ignoreIllegals: true }).value
  const lines = content.length === 0 ? [""] : content.split("\n")

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant="outline">{normalizedLanguage}</Badge>
          {truncated ? <Badge variant="secondary">已截断</Badge> : null}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(content)}>
          <Copy data-icon="inline-start" />
          复制
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] overflow-auto text-xs leading-5">
        <pre className="select-none border-r bg-muted/40 px-3 py-3 text-right text-muted-foreground">
          {lines.map((_, index) => (
            <span key={index} className="block">
              {index + 1}
            </span>
          ))}
        </pre>
        <pre className="overflow-visible p-3">
          <code dangerouslySetInnerHTML={{ __html: highlighted }} />
        </pre>
      </div>
    </div>
  )
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

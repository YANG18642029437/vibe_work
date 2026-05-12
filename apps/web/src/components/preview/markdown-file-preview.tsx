import { useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"
import { Button } from "@/components/ui/button"
import { CodeFilePreview } from "./code-file-preview"

export function MarkdownFilePreview({ content, truncated }: { content: string; truncated?: boolean }) {
  const [mode, setMode] = useState<"preview" | "source">("preview")

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <Button type="button" size="sm" variant={mode === "preview" ? "secondary" : "ghost"} onClick={() => setMode("preview")}>
          预览
        </Button>
        <Button type="button" size="sm" variant={mode === "source" ? "secondary" : "ghost"} onClick={() => setMode("source")}>
          源码
        </Button>
      </div>
      {mode === "source" ? (
        <CodeFilePreview content={content} language="markdown" truncated={truncated} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-4 text-sm leading-6">
          {truncated ? <p className="mb-3 text-xs text-muted-foreground">文件已截断，以下预览不是完整内容。</p> : null}
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )
}

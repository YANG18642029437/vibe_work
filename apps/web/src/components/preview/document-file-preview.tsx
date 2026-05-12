import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"
import { CodeFilePreview } from "./code-file-preview"

function resolveBodyUrl(preview: WorkspaceFilePreview): string | undefined {
  const body = preview.preview
  if (body.type !== "pdf" && body.type !== "image") {
    return undefined
  }
  return body.url
}

export function DocumentFilePreview({
  preview,
  rawUrl,
}: {
  preview: WorkspaceFilePreview
  rawUrl?: string
}) {
  const body = preview.preview
  const renderUrl = rawUrl ?? resolveBodyUrl(preview)
  if (body.type === "pdf") {
    if (!renderUrl) {
      return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">PDF 预览地址未准备好</div>
    }
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b px-3 py-2 text-xs">
          <span className="truncate">{preview.path}</span>
          <Button asChild type="button" size="sm" variant="outline">
            <a href={renderUrl} target="_blank" rel="noreferrer">
              <ExternalLink data-icon="inline-start" />
              打开
            </a>
          </Button>
        </div>
        <iframe title={preview.name} src={renderUrl} className="min-h-0 flex-1 bg-background" />
      </div>
    )
  }

  if (body.type === "image") {
    if (!renderUrl) {
      return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">图片预览地址未准备好</div>
    }
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
        <img src={renderUrl} alt={preview.name} className="max-h-full max-w-full object-contain" />
      </div>
    )
  }

  if (body.type === "spreadsheet") {
    const sheet = body.sheets.find((item) => item.name === body.activeSheet) ?? body.sheets[0]
    return (
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {sheet?.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="border px-2 py-1 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {sheet?.truncated ? <p className="mt-2 text-xs text-muted-foreground">表格已截断。</p> : null}
      </div>
    )
  }

  if (body.type === "document") {
    return <CodeFilePreview content={body.content} language="plaintext" truncated={body.truncated} />
  }

  if (body.type === "unsupported") {
    return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">{body.message}</div>
  }

  return <div className="m-3 rounded-md border px-3 py-2 text-sm text-muted-foreground">当前格式暂不支持预览。</div>
}

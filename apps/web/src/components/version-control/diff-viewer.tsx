import { html } from "diff2html"

interface DiffViewerProps {
  diff: string
  truncated?: boolean
}

export function DiffViewer({ diff, truncated }: DiffViewerProps) {
  if (!diff.trim()) {
    return <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">当前文件没有可展示的 Git diff。</div>
  }

  try {
    const rendered = html(diff, {
      drawFileList: false,
      matching: "lines",
      outputFormat: "line-by-line",
    })
    return (
      <div className="space-y-2">
        {truncated ? <div className="text-xs text-amber-500">Diff 已截断，仅展示前半部分。</div> : null}
        <div
          className="overflow-auto rounded-md border border-border bg-background text-sm"
          dangerouslySetInnerHTML={{ __html: rendered }}
        />
      </div>
    )
  } catch {
    return (
      <pre className="overflow-auto rounded-md border border-border bg-muted/30 p-3 text-xs leading-5">
        {diff}
      </pre>
    )
  }
}

import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { CodeFilePreview } from "./code-file-preview"
import { DocumentFilePreview } from "./document-file-preview"
import { MarkdownFilePreview } from "./markdown-file-preview"

export interface OpenedPreviewFile {
  path: string
  status: "loading" | "ready" | "failed"
  preview?: WorkspaceFilePreviewData
  rawUrl?: string
  error?: string
}

export function WorkspaceFilePreview({ file }: { file: OpenedPreviewFile }) {
  if (file.status === "loading") {
    return <div className="p-3 text-sm text-muted-foreground">正在加载文件预览...</div>
  }
  if (file.status === "failed") {
    return <div className="m-3 rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">{file.error}</div>
  }
  if (!file.preview) {
    return <div className="p-3 text-sm text-muted-foreground">文件预览不存在</div>
  }

  const body = file.preview.preview
  if (body.type === "code" || body.type === "text") {
    return <CodeFilePreview content={body.content} language={file.preview.language} truncated={file.preview.truncated} />
  }
  if (body.type === "markdown") {
    return <MarkdownFilePreview content={body.content} truncated={file.preview.truncated} />
  }
  return <DocumentFilePreview preview={file.preview} rawUrl={file.rawUrl} />
}

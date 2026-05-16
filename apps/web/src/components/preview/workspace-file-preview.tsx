import { useState } from "react"
import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { Button } from "@/components/ui/button"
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

export function WorkspaceFilePreview({
  file,
  onSave,
}: {
  file: OpenedPreviewFile
  onSave?: (path: string, content: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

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
  if (body.type === "code" || body.type === "text" || body.type === "markdown") {
    const canEdit = Boolean(onSave) && !file.preview.truncated
    const readonlyPreview =
      body.type === "markdown" ? (
        <MarkdownFilePreview content={body.content} truncated={file.preview.truncated} />
      ) : (
        <CodeFilePreview content={body.content} language={file.preview.language} truncated={file.preview.truncated} />
      )
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-end gap-2 border-b px-3 py-2">
          {editing ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditing(false)
                  setSaveError(null)
                }}
                disabled={saving}
              >
                取消
              </Button>
              <Button size="sm" onClick={() => void saveDraft()} disabled={saving}>
                {saving ? "保存中..." : "保存"}
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(body.content)
                setSaveError(null)
                setEditing(true)
              }}
              disabled={!canEdit}
            >
              编辑
            </Button>
          )}
        </div>
        {saveError ? <div className="border-b px-3 py-2 text-sm text-destructive">{saveError}</div> : null}
        {editing ? (
          <textarea
            aria-label="文件内容"
            className="min-h-0 flex-1 resize-none bg-background p-3 font-mono text-sm outline-none"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        ) : (
          readonlyPreview
        )}
      </div>
    )
  }
  return <DocumentFilePreview preview={file.preview} rawUrl={file.rawUrl} />

  async function saveDraft() {
    if (!onSave) {
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(file.path, draft)
      setEditing(false)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "文件保存失败")
    } finally {
      setSaving(false)
    }
  }
}

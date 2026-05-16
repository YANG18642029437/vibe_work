import { useEffect, useMemo, useRef, useState } from "react"
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands"
import { css } from "@codemirror/lang-css"
import { html } from "@codemirror/lang-html"
import { java } from "@codemirror/lang-java"
import { javascript } from "@codemirror/lang-javascript"
import { json } from "@codemirror/lang-json"
import { markdown } from "@codemirror/lang-markdown"
import { python } from "@codemirror/lang-python"
import { sql } from "@codemirror/lang-sql"
import { syntaxHighlighting } from "@codemirror/language"
import { EditorState, type Extension } from "@codemirror/state"
import { oneDark, oneDarkHighlightStyle } from "@codemirror/theme-one-dark"
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from "@codemirror/view"
import hljs from "highlight.js"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"
import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { Badge } from "@/components/ui/badge"
import { isWorkspaceWebMutationProtectedPath } from "@/lib/workspace-path-policy"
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
    const protectedReadonly = isWorkspaceWebMutationProtectedPath(file.preview.path)
    const canEdit = Boolean(onSave) && !file.preview.truncated && !protectedReadonly
    const readonlyPreview =
      body.type === "markdown" ? (
        <MarkdownFilePreview content={body.content} truncated={file.preview.truncated} />
      ) : (
        <CodeFilePreview content={body.content} language={file.preview.language} truncated={file.preview.truncated} />
      )
    if (canEdit && onSave) {
      return (
        <EditableTextFilePreview
          key={`${file.path}:${body.content}`}
          path={file.path}
          content={body.content}
          language={body.type === "markdown" ? "markdown" : file.preview.language}
          type={body.type}
          onSave={onSave}
        />
      )
    }
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-end gap-2 border-b px-3 py-2">
          <span className="text-xs text-muted-foreground">{protectedReadonly ? "受保护目录只读" : "只读预览"}</span>
        </div>
        {readonlyPreview}
      </div>
    )
  }
  return <DocumentFilePreview preview={file.preview} rawUrl={file.rawUrl} />
}

function EditableTextFilePreview({
  path,
  content,
  language,
  type,
  onSave,
}: {
  path: string
  content: string
  language?: string
  type: "code" | "text" | "markdown"
  onSave: (path: string, content: string) => Promise<void>
}) {
  const [draft, setDraft] = useState(content)
  const [saveState, setSaveState] = useState<"saved" | "dirty" | "saving" | "failed">("saved")
  const [saveError, setSaveError] = useState<string | null>(null)
  const normalizedLanguage = normalizeHighlightLanguage(language)

  useEffect(() => {
    if (draft === content) {
      return
    }
    let active = true
    const timeout = window.setTimeout(() => {
      setSaveState("saving")
      setSaveError(null)
      void onSave(path, draft)
        .then(() => {
          if (active) {
            setSaveState("saved")
          }
        })
        .catch((error: unknown) => {
          if (active) {
            setSaveState("failed")
            setSaveError(error instanceof Error ? error.message : "文件自动保存失败")
          }
        })
    }, 800)
    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [content, draft, onSave, path])

  function updateDraft(value: string) {
    setDraft(value)
    setSaveState(value === content ? "saved" : "dirty")
    setSaveError(null)
  }

  if (type === "markdown") {
    return (
      <div className="grid h-full min-h-0 grid-cols-2 bg-background">
        <div className="flex min-h-0 flex-col border-r">
          <EditableFileHeader language="markdown" saveState={saveState} />
          {saveError ? <div className="border-b px-3 py-2 text-sm text-destructive">{saveError}</div> : null}
          <CodeMirrorEditor value={draft} language="markdown" onChange={updateDraft} />
        </div>
        <div className="flex min-h-0 flex-col">
          <div className="flex h-10 items-center border-b px-3 text-xs font-medium text-muted-foreground">Markdown 预览</div>
          <div className="min-h-0 flex-1 overflow-auto p-4 text-sm leading-6">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {draft}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <EditableFileHeader language={normalizedLanguage} saveState={saveState} />
      {saveError ? <div className="border-b px-3 py-2 text-sm text-destructive">{saveError}</div> : null}
      <CodeMirrorEditor value={draft} language={normalizedLanguage} onChange={updateDraft} />
    </div>
  )
}

function EditableFileHeader({ language, saveState }: { language: string; saveState: "saved" | "dirty" | "saving" | "failed" }) {
  return (
    <div className="flex h-10 items-center justify-between gap-2 border-b px-3 text-xs">
      <Badge variant="outline">{language}</Badge>
      <span className="text-muted-foreground">
        {saveState === "saving"
          ? "自动保存中..."
          : saveState === "failed"
            ? "自动保存失败"
            : saveState === "dirty"
              ? "等待自动保存"
              : "已自动保存"}
      </span>
    </div>
  )
}

function normalizeHighlightLanguage(language?: string) {
  if (language && hljs.getLanguage(language)) {
    return language
  }
  return "plaintext"
}

function codeMirrorLanguageExtension(language: string): Extension | undefined {
  switch (language) {
    case "html":
    case "xml":
      return html()
    case "javascript":
    case "jsx":
      return javascript({ jsx: true })
    case "typescript":
    case "tsx":
      return javascript({ jsx: language === "tsx", typescript: true })
    case "css":
      return css()
    case "json":
      return json()
    case "markdown":
      return markdown()
    case "java":
      return java()
    case "python":
      return python()
    case "sql":
      return sql()
    default:
      return undefined
  }
}

function CodeMirrorEditor({
  value,
  language,
  onChange,
}: {
  value: string
  language: string
  onChange: (value: string) => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)
  const languageExtension = useMemo(() => codeMirrorLanguageExtension(language), [language])

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    const host = hostRef.current
    if (!host) {
      return
    }
    const extensions: Extension[] = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      drawSelection(),
      history(),
      EditorState.tabSize.of(2),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      oneDark,
      syntaxHighlighting(oneDarkHighlightStyle, { fallback: true }),
      workspaceEditorTheme,
      EditorView.contentAttributes.of({
        "aria-label": "文件内容",
        role: "textbox",
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString())
        }
      }),
    ]
    if (languageExtension) {
      extensions.push(languageExtension)
    }
    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: valueRef.current,
        extensions,
      }),
    })
    ;(host as WorkspaceCodeEditorHost).__workspaceEditorView = view
    viewRef.current = view
    return () => {
      delete (host as WorkspaceCodeEditorHost).__workspaceEditorView
      view.destroy()
      viewRef.current = null
    }
  }, [languageExtension])

  useEffect(() => {
    const view = viewRef.current
    if (!view || view.state.doc.toString() === value) {
      return
    }
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
    })
  }, [value])

  return <div ref={hostRef} data-testid="workspace-code-editor" className="min-h-0 flex-1 overflow-hidden" />
}

type WorkspaceCodeEditorHost = HTMLDivElement & {
  __workspaceEditorView?: EditorView
}

const workspaceEditorTheme = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--background)",
  },
  ".cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
    fontSize: "12px",
    lineHeight: "20px",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "12px 0",
  },
  ".cm-line": {
    padding: "0 12px",
  },
  ".cm-gutters": {
    backgroundColor: "color-mix(in oklab, var(--muted) 40%, transparent)",
    borderRight: "1px solid var(--border)",
  },
  ".cm-focused": {
    outline: "none",
  },
})

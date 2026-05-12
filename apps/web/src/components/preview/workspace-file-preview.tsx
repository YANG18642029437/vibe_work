import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs"
import pdfWorkerUrl from "pdfjs-dist/legacy/build/pdf.worker.mjs?url"
import type { PDFDocumentProxy } from "pdfjs-dist"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"
import { FileText, Loader2, Table2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl

interface WorkspaceFilePreviewViewProps {
  file: {
    path: string
    preview?: WorkspaceFilePreview
    rawUrl?: string
    error?: string
  }
}

export function WorkspaceFilePreviewView({ file }: WorkspaceFilePreviewViewProps) {
  if (file.error) {
    return <div className="m-3 rounded-md border border-destructive/40 px-3 py-2 text-xs text-destructive">{file.error}</div>
  }
  if (!file.preview) {
    return <div className="p-4 text-sm text-muted-foreground">文件预览尚未加载</div>
  }

  const preview = file.preview.preview
  if (preview.type === "code" || preview.type === "text") {
    return <CodePreview preview={file.preview} content={preview.content} />
  }
  if (preview.type === "markdown") {
    return <MarkdownPreview preview={file.preview} content={preview.content} />
  }
  if (preview.type === "pdf") {
    return <PdfPreview fileName={file.preview.name} contentBase64={preview.contentBase64} mimeType={preview.mimeType} />
  }
  if (preview.type === "image") {
    return <ImagePreview fileName={file.preview.name} rawUrl={file.rawUrl} />
  }
  if (preview.type === "spreadsheet") {
    return <SpreadsheetPreview preview={file.preview} />
  }
  if (preview.type === "document") {
    return <CodePreview preview={file.preview} content={preview.content} />
  }
  if (preview.type !== "unsupported") {
    return <UnsupportedInline message="当前文件格式暂不支持预览" />
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
      <FileText className="size-10" />
      <div className="font-medium text-foreground">{preview.message}</div>
      <div>{file.preview.mimeType}</div>
    </div>
  )
}

function CodePreview({ preview, content }: { preview: WorkspaceFilePreview; content: string }) {
  const lines = useMemo(() => content.split("\n"), [content])
  const language = preview.language ?? (preview.extension.replace(/^\./, "") || "text")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PreviewHeader preview={preview} extra={<Badge variant="outline">{language}</Badge>} />
      <div className="min-h-0 flex-1 overflow-auto bg-[#0d1117]">
        <pre className="grid grid-cols-[auto_1fr] gap-x-4 p-4 font-mono text-xs leading-5 text-slate-100">
          {lines.map((line, index) => (
            <Line key={`${index}-${line}`} line={line} index={index} />
          ))}
        </pre>
      </div>
    </div>
  )
}

function Line({ line, index }: { line: string; index: number }) {
  return (
    <>
      <span className="select-none text-right text-slate-500">{index + 1}</span>
      <code className="min-w-0 whitespace-pre">{line || " "}</code>
    </>
  )
}

function MarkdownPreview({ preview, content }: { preview: WorkspaceFilePreview; content: string }) {
  const [mode, setMode] = useState<"preview" | "source">("preview")
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PreviewHeader
        preview={preview}
        extra={
          <div className="flex items-center gap-1">
            <Button size="sm" variant={mode === "preview" ? "secondary" : "ghost"} onClick={() => setMode("preview")}>
              预览
            </Button>
            <Button size="sm" variant={mode === "source" ? "secondary" : "ghost"} onClick={() => setMode("source")}>
              源码
            </Button>
          </div>
        }
      />
      {mode === "source" ? (
        <CodePreview preview={preview} content={content} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto p-5">
          <div className="prose prose-invert max-w-none prose-pre:bg-[#0d1117] prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5">
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {content}
            </ReactMarkdown>
          </div>
        </div>
      )}
    </div>
  )
}

function PdfPreview({
  fileName,
  contentBase64,
  mimeType,
}: {
  fileName: string
  contentBase64?: string
  mimeType?: string
}) {
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!contentBase64) {
      setPdfDocument(null)
      setPageCount(0)
      setError(null)
      setLoading(false)
      return
    }

    const pdfContent = contentBase64
    let cancelled = false
    let loadedDocument: PDFDocumentProxy | null = null
    let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null

    async function loadPdf() {
      setLoading(true)
      setError(null)
      setPdfDocument(null)
      setPageCount(0)
      try {
        const data = decodeBase64ToBytes(pdfContent)
        loadingTask = pdfjsLib.getDocument({ data })
        loadedDocument = await loadingTask.promise
        if (cancelled) {
          await loadedDocument.destroy()
          return
        }
        setPdfDocument(loadedDocument)
        setPageCount(loadedDocument.numPages)
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "PDF 渲染失败")
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void loadPdf()
    return () => {
      cancelled = true
      if (typeof loadingTask?.destroy === "function") {
        void loadingTask.destroy()
      }
      if (typeof loadedDocument?.destroy === "function") {
        void loadedDocument.destroy()
      }
    }
  }, [contentBase64])

  if (!contentBase64) {
    return <UnsupportedInline message="PDF 预览内容未准备好" />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <span className="truncate">{fileName}</span>
        <div className="flex shrink-0 items-center gap-2 text-muted-foreground">
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : null}
          <Badge variant="outline">{mimeType ?? "application/pdf"}</Badge>
          {pageCount > 0 ? <Badge variant="secondary">{pageCount} 页</Badge> : null}
        </div>
      </div>
      {error ? (
        <UnsupportedInline message={`PDF 渲染失败：${error}`} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto bg-[#2f3033] px-4 py-5">
          {loading && !pdfDocument ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              正在渲染 PDF...
            </div>
          ) : null}
          {pdfDocument ? (
            <div className="mx-auto flex w-fit flex-col gap-5">
              {Array.from({ length: pageCount }, (_, index) => (
                <PdfCanvasPage key={index + 1} pdfDocument={pdfDocument} pageNumber={index + 1} fileName={fileName} />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}

function PdfCanvasPage({
  pdfDocument,
  pageNumber,
  fileName,
}: {
  pdfDocument: PDFDocumentProxy
  pageNumber: number
  fileName: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    let cancelled = false
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | null = null

    async function renderPage() {
      const canvas = canvasRef.current
      if (!canvas) {
        return
      }
      setError(null)
      setRendered(false)
      try {
        const page = await pdfDocument.getPage(pageNumber)
        const viewport = page.getViewport({ scale: 1.25 })
        const pixelRatio = window.devicePixelRatio || 1
        const context = canvas.getContext("2d")
        if (!context) {
          throw new Error("浏览器不支持 canvas 渲染")
        }
        canvas.width = Math.floor(viewport.width * pixelRatio)
        canvas.height = Math.floor(viewport.height * pixelRatio)
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
        renderTask = page.render({ canvas, canvasContext: context, viewport })
        await renderTask.promise
        if (!cancelled) {
          setRendered(true)
        }
      } catch (renderError) {
        if (isPdfRenderCancelled(renderError)) {
          return
        }
        if (!cancelled) {
          setError(renderError instanceof Error ? renderError.message : "页面渲染失败")
        }
      }
    }

    void renderPage()
    return () => {
      cancelled = true
      if (typeof renderTask?.cancel === "function") {
        renderTask.cancel()
      }
    }
  }, [fileName, pageNumber, pdfDocument])

  return (
    <div className="overflow-hidden rounded border bg-background shadow-sm">
      <div className="flex items-center justify-between border-b px-3 py-1.5 text-xs text-muted-foreground">
        <span>第 {pageNumber} 页</span>
        {!rendered && !error ? <span>渲染中...</span> : null}
        {error ? <span className="text-destructive">{error}</span> : null}
      </div>
      <canvas ref={canvasRef} role="img" aria-label={`${fileName} 第 ${pageNumber} 页`} className="block max-w-full" />
    </div>
  )
}

function ImagePreview({ fileName, rawUrl }: { fileName: string; rawUrl?: string }) {
  if (!rawUrl) {
    return <UnsupportedInline message="图片预览地址未准备好" />
  }
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted p-4">
      <img src={rawUrl} alt={fileName} className="max-h-full max-w-full object-contain" />
    </div>
  )
}

function SpreadsheetPreview({ preview }: { preview: WorkspaceFilePreview }) {
  const spreadsheet = preview.preview.type === "spreadsheet" ? preview.preview : null
  const activeSheet = spreadsheet?.sheets[0]
  if (!spreadsheet || !activeSheet) {
    return <UnsupportedInline message="表格为空，暂无可预览内容" />
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PreviewHeader preview={preview} extra={<Badge variant="outline">{activeSheet.name}</Badge>} />
      <div className="flex items-center gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
        <Table2 className="size-4" />
        最多展示 {spreadsheet.maxRows} 行 / {spreadsheet.maxColumns} 列
        {activeSheet.truncated ? <Badge variant="outline">已截断</Badge> : null}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        <table className="min-w-full border-collapse text-xs">
          <tbody>
            {activeSheet.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={`${rowIndex}-${cellIndex}`} className="max-w-64 border px-2 py-1 align-top">
                    <span className="line-clamp-3 break-words">{cell}</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function PreviewHeader({
  preview,
  extra,
}: {
  preview: WorkspaceFilePreview
  extra?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs">
      <span className="min-w-0 truncate">{preview.path}</span>
      <div className="flex shrink-0 items-center gap-2">
        {preview.truncated ? <Badge variant="outline">已截断</Badge> : null}
        {extra}
      </div>
    </div>
  )
}

function decodeBase64ToBytes(contentBase64: string) {
  const binary = globalThis.atob(contentBase64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function isPdfRenderCancelled(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === "RenderingCancelledException" || error.message.toLowerCase().includes("cancelled"))
  )
}

function UnsupportedInline({ message }: { message: string }) {
  return <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">{message}</div>
}

import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { WorkspaceFilePreview as WorkspaceFilePreviewData } from "@/lib/api/agent-dialog-client"
import { WorkspaceFilePreview } from "@/components/preview/workspace-file-preview"

const codePreview: WorkspaceFilePreviewData = {
  path: "src/Main.java",
  name: "Main.java",
  extension: ".java",
  mimeType: "text/x-java-source",
  sizeBytes: 14,
  modifiedAt: "2026-05-12T00:00:00Z",
  kind: "code",
  language: "java",
  truncated: false,
  preview: { type: "code", content: "class Main {}\n", encoding: "utf-8", maxBytes: 262144 },
}

describe("WorkspaceFilePreview", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("renders code preview with language and line numbers", () => {
    render(<WorkspaceFilePreview file={{ path: "src/Main.java", status: "ready", preview: codePreview }} />)
    expect(screen.getByText("java")).toBeInTheDocument()
    expect(screen.getByText("1")).toBeInTheDocument()
    expect(screen.getByText("Main").closest("code")).toHaveTextContent("class Main {}")
  })

  it("renders markdown preview and source switch", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "README.md",
          status: "ready",
          preview: {
            ...codePreview,
            path: "README.md",
            name: "README.md",
            extension: ".md",
            kind: "markdown",
            language: "markdown",
            preview: { type: "markdown", content: "# Hello\n", encoding: "utf-8", maxBytes: 262144 },
          },
        }}
      />,
    )
    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "源码" }))
    expect(screen.getByText(/# Hello/)).toBeInTheDocument()
  })

  it("renders pdf iframe", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "manual.pdf",
          status: "ready",
          preview: {
            ...codePreview,
            path: "manual.pdf",
            name: "manual.pdf",
            extension: ".pdf",
            kind: "pdf",
            mimeType: "application/pdf",
            preview: { type: "pdf", url: "/v1/sessions/adlg_1/workspace/files/raw?path=manual.pdf" },
          },
        }}
      />,
    )
    expect(screen.getByTitle("manual.pdf")).toBeInTheDocument()
  })

  it("renders spreadsheet rows", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "data.csv",
          status: "ready",
          preview: {
            ...codePreview,
            path: "data.csv",
            name: "data.csv",
            extension: ".csv",
            kind: "spreadsheet",
            preview: {
              type: "spreadsheet",
              activeSheet: "data.csv",
              maxRows: 100,
              maxColumns: 50,
              sheets: [{ name: "data.csv", rows: [["name", "score"], ["Alice", "9"]], truncated: false }],
            },
          },
        }}
      />,
    )
    expect(screen.getByText("Alice")).toBeInTheDocument()
    expect(screen.getByText("score")).toBeInTheDocument()
  })

  it("renders failed state", () => {
    render(<WorkspaceFilePreview file={{ path: "missing.md", status: "failed", error: "FILE_NOT_FOUND" }} />)
    expect(screen.getByText("FILE_NOT_FOUND")).toBeInTheDocument()
  })

  it("auto-saves text-like workspace files without manual edit or save buttons", async () => {
    vi.useFakeTimers()
    const onSave = vi.fn().mockResolvedValue(undefined)
    const { container } = render(<WorkspaceFilePreview file={{ path: "src/Main.java", status: "ready", preview: codePreview }} onSave={onSave} />)

    expect(screen.queryByRole("button", { name: "编辑" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "保存" })).not.toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "文件内容" })).toHaveTextContent("class Main {}")
    expect(screen.getByText("java")).toBeInTheDocument()
    expect(screen.getByText("1")).toBeInTheDocument()

    const editorHost = container.querySelector("[data-testid='workspace-code-editor']") as
      | (HTMLDivElement & {
          __workspaceEditorView?: {
            state: { doc: { length: number } }
            dispatch: (transaction: { changes: { from: number; to: number; insert: string } }) => void
          }
        })
      | null
    expect(editorHost?.__workspaceEditorView).toBeDefined()
    act(() => {
      const view = editorHost?.__workspaceEditorView
      view?.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: "class Main {} // edited\n" },
      })
    })
    expect(onSave).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(900)
      await Promise.resolve()
    })

    expect(onSave).toHaveBeenCalledWith("src/Main.java", "class Main {} // edited\n")
  })

  it("keeps syntax highlighting visible while editing code files", () => {
    const { container } = render(
      <WorkspaceFilePreview
        file={{
          path: "index.html",
          status: "ready",
          preview: {
            ...codePreview,
            path: "index.html",
            name: "index.html",
            extension: ".html",
            kind: "code",
            language: "html",
            preview: { type: "code", content: "<!doctype html>\n<html></html>\n", encoding: "utf-8", maxBytes: 262144 },
          },
        }}
        onSave={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    expect(screen.getAllByText("html").length).toBeGreaterThan(0)
    expect(screen.getByRole("textbox", { name: "文件内容" })).toHaveTextContent("<!doctype html>")
    expect(container.querySelector(".cm-content")).toBeInTheDocument()
    expect(container.querySelector(".cm-line")).toBeInTheDocument()
  })

  it("shows editable markdown source next to rendered markdown preview", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: "README.md",
          status: "ready",
          preview: {
            ...codePreview,
            path: "README.md",
            name: "README.md",
            extension: ".md",
            kind: "markdown",
            language: "markdown",
            preview: { type: "markdown", content: "# Hello\n", encoding: "utf-8", maxBytes: 262144 },
          },
        }}
        onSave={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    expect(screen.getByRole("textbox", { name: "文件内容" })).toHaveTextContent("# Hello")
    expect(screen.getAllByTestId("workspace-code-editor")).toHaveLength(1)
    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument()
    expect(screen.getByText("Markdown 预览")).toBeInTheDocument()
  })

  it("renders protected runtime files as read-only even when saving is available", () => {
    render(
      <WorkspaceFilePreview
        file={{
          path: ".skills/demo/SKILL.md",
          status: "ready",
          preview: {
            ...codePreview,
            path: ".skills/demo/SKILL.md",
            name: "SKILL.md",
            extension: ".md",
            kind: "markdown",
            language: "markdown",
            preview: { type: "markdown", content: "# Skill\n", encoding: "utf-8", maxBytes: 262144 },
          },
        }}
        onSave={vi.fn().mockResolvedValue(undefined)}
      />,
    )

    expect(screen.getByText("受保护目录只读")).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: "文件内容" })).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Skill" })).toBeInTheDocument()
  })
})

import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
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

  it("edits and saves text-like workspace files", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<WorkspaceFilePreview file={{ path: "src/Main.java", status: "ready", preview: codePreview }} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "编辑" }))
    fireEvent.change(screen.getByRole("textbox", { name: "文件内容" }), {
      target: { value: "class Main { int value = 1; }\n" },
    })
    fireEvent.click(screen.getByRole("button", { name: "保存" }))

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith("src/Main.java", "class Main { int value = 1; }\n")
    })
  })
})

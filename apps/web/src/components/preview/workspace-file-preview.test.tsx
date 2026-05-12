import { render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WorkspaceFilePreviewView } from "./workspace-file-preview"

const pdfMocks = vi.hoisted(() => {
  const renderPage = vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() }))
  const getViewport = vi.fn(() => ({ width: 320, height: 480 }))
  const getPage = vi.fn(async () => ({ getViewport, render: renderPage }))
  const getDocument = vi.fn(() => ({ promise: Promise.resolve({ numPages: 1, getPage }) }))
  return { getDocument, getPage, getViewport, renderPage }
})

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  GlobalWorkerOptions: {},
  getDocument: pdfMocks.getDocument,
}))

vi.mock("pdfjs-dist/legacy/build/pdf.worker.mjs?url", () => ({
  default: "/pdf.worker.mjs",
}))

describe("WorkspaceFilePreviewView", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      setTransform: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    pdfMocks.getDocument.mockClear()
    pdfMocks.getPage.mockClear()
    pdfMocks.getViewport.mockClear()
    pdfMocks.renderPage.mockClear()
  })

  it("renders a pdf file with workspace-owned canvas pages", async () => {
    render(
      <WorkspaceFilePreviewView
        file={{
          path: "test-pdf.pdf",
          preview: {
            path: "test-pdf.pdf",
            name: "test-pdf.pdf",
            extension: ".pdf",
            mimeType: "application/pdf",
            sizeBytes: 12,
            modifiedAt: "2026-05-12T00:00:00Z",
            kind: "pdf",
            truncated: false,
            preview: {
              type: "pdf",
              contentBase64: "JVBERi0xLjcK",
              encoding: "base64",
              mimeType: "application/pdf",
              maxBytes: 8388608,
            },
          },
        }}
      />,
    )

    expect(screen.getByText("test-pdf.pdf")).toBeInTheDocument()
    expect(await screen.findByLabelText("test-pdf.pdf 第 1 页")).toBeInTheDocument()
    await waitFor(() => expect(pdfMocks.renderPage).toHaveBeenCalled())
    expect(document.querySelector("object")).not.toBeInTheDocument()
    expect(document.querySelector("iframe")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /新窗口打开/ })).not.toBeInTheDocument()
  })

  it("cancels a pending pdf page render when the preview unmounts", async () => {
    const cancelRender = vi.fn()
    pdfMocks.renderPage.mockReturnValueOnce({
      promise: new Promise(() => {}),
      cancel: cancelRender,
    })

    const { unmount } = render(
      <WorkspaceFilePreviewView
        file={{
          path: "test-pdf.pdf",
          preview: {
            path: "test-pdf.pdf",
            name: "test-pdf.pdf",
            extension: ".pdf",
            mimeType: "application/pdf",
            sizeBytes: 12,
            modifiedAt: "2026-05-12T00:00:00Z",
            kind: "pdf",
            truncated: false,
            preview: {
              type: "pdf",
              contentBase64: "JVBERi0xLjcK",
              encoding: "base64",
              mimeType: "application/pdf",
              maxBytes: 8388608,
            },
          },
        }}
      />,
    )

    await waitFor(() => expect(pdfMocks.renderPage).toHaveBeenCalled())
    expect(screen.queryByText("渲染中...")).not.toBeInTheDocument()
    unmount()

    expect(cancelRender).toHaveBeenCalledTimes(1)
  })

  it("renders spreadsheet rows instead of binary text", () => {
    render(
      <WorkspaceFilePreviewView
        file={{
          path: "test-excel.xlsx",
          preview: {
            path: "test-excel.xlsx",
            name: "test-excel.xlsx",
            extension: ".xlsx",
            mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            sizeBytes: 200,
            modifiedAt: "2026-05-12T00:00:00Z",
            kind: "spreadsheet",
            truncated: false,
            preview: {
              type: "spreadsheet",
              activeSheet: "Sheet1",
              maxRows: 100,
              maxColumns: 50,
              sheets: [
                {
                  name: "Sheet1",
                  rows: [
                    ["name", "score"],
                    ["Alice", "9"],
                  ],
                  truncated: false,
                },
              ],
            },
          },
        }}
      />,
    )

    expect(screen.getByText("Sheet1")).toBeInTheDocument()
    expect(screen.getByText("Alice")).toBeInTheDocument()
    expect(screen.queryByText(/PK/)).not.toBeInTheDocument()
  })
})

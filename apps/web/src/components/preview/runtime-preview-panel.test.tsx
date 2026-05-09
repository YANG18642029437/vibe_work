import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RuntimePreviewPanel } from "./runtime-preview-panel"

describe("RuntimePreviewPanel", () => {
  it("renders ready preview iframe", () => {
    const onRefresh = vi.fn()
    render(
      <RuntimePreviewPanel
        preview={{
          projectId: "project_1",
          status: "ready",
          port: 3000,
          url: "http://127.0.0.1:3000",
          source: "configured",
          checkedAt: "2026-05-08T00:00:00Z",
          message: null,
        }}
        loading={false}
        onRefresh={onRefresh}
      />,
    )

    expect(screen.getByTitle("runtime-preview")).toBeInTheDocument()
    expect(screen.getByText("http://127.0.0.1:3000")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "刷新预览" }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it("renders not configured state", () => {
    render(<RuntimePreviewPanel loading={false} onRefresh={() => {}} />)
    expect(screen.getByText("预览能力暂未配置")).toBeInTheDocument()
    expect(screen.getByText(/VIBE_WORK_PREVIEW_PORT/)).toBeInTheDocument()
  })
})

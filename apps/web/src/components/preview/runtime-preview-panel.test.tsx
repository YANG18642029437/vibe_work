import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RuntimePreviewPanel } from "./runtime-preview-panel"
import { EDITOR_TAB, LOCAL_INTRANET_TAB } from "./runtime-preview-tabs"
import type { RuntimePreviewTarget } from "./runtime-preview-targets"

describe("RuntimePreviewPanel", () => {
  it("shows a default page before any preview target is running", () => {
    render(<RuntimePreviewPanel loading={false} onRefresh={() => {}} previewTargets={[]} />)

    expect(screen.getByText("预览暂未启动")).toBeInTheDocument()
    expect(screen.getByText("启动默认预览后，这里会自动显示运行中的页面。")).toBeInTheDocument()
  })

  it("opens the default target and can switch and refresh the iframe", () => {
    const onRefresh = vi.fn()
    const targets: RuntimePreviewTarget[] = [
      target("run-profile:web", "Web 前端", "http://127.0.0.1:3000/", true),
      target("run-profile:docs", "文档站点", "http://127.0.0.1:5174/"),
    ]

    render(<RuntimePreviewPanel loading={false} onRefresh={onRefresh} previewTargets={targets} />)

    expect(screen.getByText("Web 前端")).toBeInTheDocument()
    expect(screen.getByTitle("runtime-preview")).toHaveAttribute("src", "http://127.0.0.1:3000/")

    fireEvent.click(screen.getByRole("button", { name: "切换预览" }))
    expect(screen.getByText("文档站点")).toBeInTheDocument()
    expect(screen.getByTitle("runtime-preview")).toHaveAttribute("src", "http://127.0.0.1:5174/")

    fireEvent.click(screen.getByRole("button", { name: "刷新预览" }))
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it("shows the editor guide tab when editor is opened", () => {
    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={() => {}}
        editorOpen
        activeTab={EDITOR_TAB}
      />,
    )

    expect(screen.getByRole("button", { name: "编辑器" })).toBeInTheDocument()
    expect(screen.getByText("点击左侧文件列表中的文件进行预览和修改")).toBeInTheDocument()
  })

  it("shows the local intranet tab when local intranet is opened", () => {
    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={() => {}}
        localIntranetOpen
        localIntranet={<div>内网穿透配置</div>}
        activeTab={LOCAL_INTRANET_TAB}
      />,
    )

    expect(screen.getByRole("button", { name: "内网穿透" })).toBeInTheDocument()
    expect(screen.getByText("内网穿透配置")).toBeInTheDocument()
  })
})

function target(id: string, label: string, url: string, primary = false): RuntimePreviewTarget {
  return {
    id,
    label,
    url,
    primary,
    status: "running",
  }
}

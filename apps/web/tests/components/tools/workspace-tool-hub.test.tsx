import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { WorkspaceToolHub } from "@/components/tools/workspace-tool-hub"

describe("WorkspaceToolHub", () => {
  it("renders agent-dialog settings and toggles hidden workspace files", () => {
    const onShowHiddenFilesChange = vi.fn()

    render(
      <WorkspaceToolHub
        onOpenTool={() => {}}
        showHiddenFiles={false}
        onShowHiddenFilesChange={onShowHiddenFilesChange}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Agent Dialog 设置" }))
    const switchControl = screen.getByRole("switch", { name: "显示隐藏文件和文件夹" })
    expect(switchControl).toHaveAttribute("aria-checked", "false")

    fireEvent.click(switchControl)
    expect(onShowHiddenFilesChange).toHaveBeenCalledWith(true)
  })
})

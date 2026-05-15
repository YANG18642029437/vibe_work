import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AgentDialogSettingsPanel, WorkspaceToolHub } from "@/components/tools/workspace-tool-hub"

describe("WorkspaceToolHub", () => {
  it("opens agent-dialog settings as a workspace tool tab", () => {
    const onOpenTool = vi.fn()

    render(<WorkspaceToolHub onOpenTool={onOpenTool} />)

    fireEvent.click(screen.getByRole("button", { name: "Agent Dialog 设置" }))

    expect(onOpenTool).toHaveBeenCalledWith("agent-dialog-settings")
    expect(screen.queryByRole("switch", { name: "显示隐藏文件和文件夹" })).not.toBeInTheDocument()
  })

  it("renders agent-dialog settings panel and toggles hidden workspace files", () => {
    const onShowHiddenFilesChange = vi.fn()

    render(
      <AgentDialogSettingsPanel
        showHiddenFiles={false}
        onShowHiddenFilesChange={onShowHiddenFilesChange}
      />,
    )

    const switchControl = screen.getByRole("switch", { name: "显示隐藏文件和文件夹" })
    expect(switchControl).toHaveAttribute("aria-checked", "false")

    fireEvent.click(switchControl)
    expect(onShowHiddenFilesChange).toHaveBeenCalledWith(true)
  })
})

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AgentDialogSettingsPanel, WorkspaceToolHub } from "@/components/tools/workspace-tool-hub"
import { buildWorkspaceToolAvailability } from "@/lib/workspace-tool-availability"

describe("WorkspaceToolHub", () => {
  it("hides preview entry until vibe-work-workspace-preview skill is installed", () => {
    render(<WorkspaceToolHub onOpenTool={() => {}} toolAvailability={buildWorkspaceToolAvailability([])} />)

    expect(screen.queryByRole("button", { name: "预览" })).not.toBeInTheDocument()
  })

  it("shows preview entry when vibe-work-workspace-preview skill is installed", () => {
    const onOpenTool = vi.fn()

    render(
      <WorkspaceToolHub
        onOpenTool={onOpenTool}
        toolAvailability={buildWorkspaceToolAvailability([{ skillCode: "vibe-work-workspace-preview", installed: true }])}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "预览" }))
    expect(onOpenTool).toHaveBeenCalledWith("preview")
  })

  it("hides version control until vibe-work-git-governance skill is installed", () => {
    render(<WorkspaceToolHub onOpenTool={() => {}} toolAvailability={buildWorkspaceToolAvailability([])} />)

    expect(screen.queryByRole("button", { name: "版本控制" })).not.toBeInTheDocument()
  })

  it("shows version control when vibe-work-git-governance skill is installed", () => {
    const onOpenTool = vi.fn()

    render(
      <WorkspaceToolHub
        onOpenTool={onOpenTool}
        toolAvailability={buildWorkspaceToolAvailability([
          { skillCode: "vibe-work-git-governance", installed: true },
        ])}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "版本控制" }))
    expect(onOpenTool).toHaveBeenCalledWith("version-control")
  })

  it("hides local intranet until vibe-work-local-intranet skill is installed", () => {
    render(<WorkspaceToolHub onOpenTool={() => {}} toolAvailability={buildWorkspaceToolAvailability([])} />)

    expect(screen.queryByRole("button", { name: "内网穿透" })).not.toBeInTheDocument()
  })

  it("shows local intranet when vibe-work-local-intranet skill is installed", () => {
    const onOpenTool = vi.fn()

    render(
      <WorkspaceToolHub
        onOpenTool={onOpenTool}
        toolAvailability={buildWorkspaceToolAvailability([
          { skillCode: "vibe-work-local-intranet", installed: true },
        ])}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "内网穿透" }))
    expect(onOpenTool).toHaveBeenCalledWith("local-intranet")
  })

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
        workspaceSystemPromptContent="# Workspace Runtime Instructions"
        onShowHiddenFilesChange={onShowHiddenFilesChange}
      />,
    )

    const switchControl = screen.getByRole("switch", { name: "显示隐藏文件和文件夹" })
    expect(switchControl).toHaveAttribute("aria-checked", "false")
    expect(screen.getByText("Workspace System Prompt")).toBeInTheDocument()
    expect(screen.getByText("# Workspace Runtime Instructions")).toBeInTheDocument()

    fireEvent.click(switchControl)
    expect(onShowHiddenFilesChange).toHaveBeenCalledWith(true)
  })
})

import { fireEvent, render, screen } from "@testing-library/react"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { MessageInputToolbar } from "@/components/chat/message-input-toolbar"

describe("MessageInputToolbar", () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: vi.fn(),
      writable: true,
    })
  })

  it("shows mode selector, context usage and slash trigger", () => {
    const onModeChange = vi.fn()

    render(
      <MessageInputToolbar
        permissionMode="acceptEdits"
        updatingPermissionMode={false}
        onPermissionModeChange={onModeChange}
        showAttachmentButton={true}
        onCycleThinkingMode={vi.fn()}
        thinkingDisabled={false}
        thinkingLabel="Thinking: auto"
        slashCommands={["/help"]}
        showSlashMenu={false}
        onToggleSlashMenu={vi.fn()}
        onAttachmentClick={vi.fn()}
        contextUsage={{
          usedTokens: 1200,
          totalTokens: 8000,
          remainingTokens: 6800,
          usedPercent: 15,
          remainingPercent: 85,
          source: "provider",
        }}
        showStopButton={false}
        canQueue={false}
        showSendButton={true}
        interrupting={false}
        sending={false}
        sendDisabled={false}
        hasMessageToSend={true}
        onInterrupt={vi.fn()}
      />,
    )

    expect(screen.getByRole("combobox", { name: "权限模式快捷切换" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "工具与 slash 命令" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "语音输入" })).not.toBeInTheDocument()
    expect(screen.getByText("15%")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("combobox", { name: "权限模式快捷切换" }))
    fireEvent.click(screen.getByRole("option", { name: "修改前先询问" }))
    expect(onModeChange).toHaveBeenCalledWith("default")
  })

  it("shows an unavailable placeholder without provider usage", () => {
    render(
      <MessageInputToolbar
        permissionMode="acceptEdits"
        updatingPermissionMode={false}
        onPermissionModeChange={vi.fn()}
        showAttachmentButton={false}
        onCycleThinkingMode={vi.fn()}
        thinkingDisabled={false}
        thinkingLabel="Thinking: auto"
        slashCommands={[]}
        showSlashMenu={false}
        onToggleSlashMenu={vi.fn()}
        onAttachmentClick={vi.fn()}
        contextUsage={undefined}
        showStopButton={false}
        canQueue={false}
        showSendButton={true}
        interrupting={false}
        sending={false}
        sendDisabled={false}
        hasMessageToSend={true}
        onInterrupt={vi.fn()}
      />,
    )

    expect(screen.queryByText("100%")).not.toBeInTheDocument()
    expect(screen.getByText("--%")).toBeInTheDocument()
  })
})

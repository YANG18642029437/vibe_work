import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { MessageInputToolbar } from "./message-input-toolbar"

describe("MessageInputToolbar", () => {
  it("renders a skill button that opens the skill dialog", async () => {
    const onOpenSkills = vi.fn()
    render(
      <MessageInputToolbar
        permissionMode="acceptEdits"
        updatingPermissionMode={false}
        onPermissionModeChange={() => undefined}
        showAttachmentButton={false}
        onAttachmentClick={() => undefined}
        onCycleThinkingMode={() => undefined}
        thinkingDisabled={false}
        thinkingLabel="自动"
        slashCommands={[]}
        showSlashMenu={false}
        onToggleSlashMenu={() => undefined}
        contextUsage={undefined}
        showStopButton={false}
        canQueue={false}
        showSendButton
        interrupting={false}
        sending={false}
        sendDisabled={false}
        hasMessageToSend={false}
        onInterrupt={() => undefined}
        onOpenSkills={onOpenSkills}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "技能" }))

    expect(onOpenSkills).toHaveBeenCalledTimes(1)
  })
})

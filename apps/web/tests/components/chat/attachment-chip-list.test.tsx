import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { AttachmentChipList } from "@/components/chat/attachment-chip-list"

describe("AttachmentChipList", () => {
  it("renders uploaded attachments and removes by upload id", () => {
    const onRemove = vi.fn()
    render(
      <AttachmentChipList
        attachments={[
          {
            uploadId: "upload_demo",
            fileName: "requirements.md",
            mimeType: "text/markdown",
            sizeBytes: 2048,
            sha256: "abc",
            storage: {
              kind: "agent_state",
              relativePath: "uploads/upload_demo/requirements.md",
            },
            createdAt: "2026-05-11T12:00:00.000Z",
          },
        ]}
        onRemove={onRemove}
      />,
    )

    expect(screen.getByText("requirements.md")).toBeInTheDocument()
    expect(screen.getByText("2 KB")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "移除附件 requirements.md" }))
    expect(onRemove).toHaveBeenCalledWith("upload_demo")
  })
})

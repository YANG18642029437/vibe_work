import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ChangedFilesList } from "@/components/files/changed-files-list"

describe("ChangedFilesList", () => {
  it("renders changed files and opens the selected path", () => {
    const onOpenFile = vi.fn()
    render(
      <ChangedFilesList
        changedFiles={[
          { path: "src/App.tsx", changeType: "updated", source: "git_status", gitStatus: "modified" },
          { path: "old.txt", changeType: "deleted", source: "observer" },
        ]}
        onOpenFile={onOpenFile}
      />,
    )

    expect(screen.getByText("src/App.tsx")).toBeInTheDocument()
    expect(screen.getByText(/modified/)).toBeInTheDocument()
    expect(screen.getByText("old.txt")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /src\/App.tsx/ }))
    expect(onOpenFile).toHaveBeenCalledWith("src/App.tsx")
  })
})

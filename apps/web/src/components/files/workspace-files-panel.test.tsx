import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { WorkspaceFileRead } from "@/lib/api/agent-dialog-client"
import { WorkspaceFilesPanel } from "./workspace-files-panel"

const mocks = vi.hoisted(() => ({
  readWorkspaceFile: vi.fn<() => Promise<WorkspaceFileRead>>(),
}))

vi.mock("@/lib/api/agent-dialog-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/agent-dialog-client")>()
  return {
    ...original,
    readWorkspaceFile: mocks.readWorkspaceFile,
  }
})

describe("WorkspaceFilesPanel", () => {
  it("renders entries and emits selected file content", async () => {
    mocks.readWorkspaceFile.mockResolvedValue({
      path: "src/App.tsx",
      content: "export const App = () => null\n",
      encoding: "utf-8",
      truncated: false,
      sizeBytes: 30,
    })
    const onFileOpen = vi.fn()

    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "src/App.tsx", name: "App.tsx", type: "file", sizeBytes: 30, modifiedAt: "2026-05-08T00:00:00Z", depth: 2 },
          ],
        }}
        agentDialogBaseUrl="http://127.0.0.1:8787"
        agentDialogSessionId="adlg_1"
        changedFiles={[]}
        onFileOpen={onFileOpen}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "App.tsx" }))

    await waitFor(() => {
      expect(mocks.readWorkspaceFile).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "src/App.tsx",
        accessToken: undefined,
      })
    })
    expect(onFileOpen).toHaveBeenCalledWith({
      path: "src/App.tsx",
      content: "export const App = () => null\n",
      truncated: false,
    })
  })

  it("opens a changed file through the recent changes list", async () => {
    mocks.readWorkspaceFile.mockResolvedValue({
      path: "src/App.tsx",
      content: "changed\n",
      encoding: "utf-8",
      truncated: false,
      sizeBytes: 8,
    })
    const onFileOpen = vi.fn()

    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [],
        }}
        agentDialogBaseUrl="http://127.0.0.1:8787"
        agentDialogSessionId="adlg_1"
        changedFiles={[{ path: "src/App.tsx", changeType: "updated", source: "git_status", gitStatus: "modified" }]}
        onFileOpen={onFileOpen}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: /src\/App.tsx/ }))

    await waitFor(() => {
      expect(mocks.readWorkspaceFile).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "src/App.tsx",
        accessToken: undefined,
      })
    })
    expect(onFileOpen).toHaveBeenCalledWith({
      path: "src/App.tsx",
      content: "changed\n",
      truncated: false,
    })
  })
})

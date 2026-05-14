import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"
import { WorkspaceFilesPanel } from "@/components/files/workspace-files-panel"

const mocks = vi.hoisted(() => ({
  previewWorkspaceFile: vi.fn<() => Promise<WorkspaceFilePreview>>(),
}))

vi.mock("@/lib/api/agent-dialog-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/agent-dialog-client")>()
  return {
    ...original,
    previewWorkspaceFile: mocks.previewWorkspaceFile,
  }
})

describe("WorkspaceFilesPanel", () => {
  it("renders entries and emits selected file content", async () => {
    mocks.previewWorkspaceFile.mockResolvedValue({
      path: "src/App.tsx",
      name: "App.tsx",
      extension: ".tsx",
      mimeType: "text/typescript",
      sizeBytes: 30,
      modifiedAt: "2026-05-08T00:00:00Z",
      kind: "code",
      language: "typescript",
      truncated: false,
      preview: {
        type: "code",
        content: "export const App = () => null\n",
        encoding: "utf-8",
        maxBytes: 262144,
      },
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
        onFileOpen={onFileOpen}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "App.tsx" }))

    await waitFor(() => {
      expect(mocks.previewWorkspaceFile).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "src/App.tsx",
        accessToken: undefined,
      })
    })
    expect(onFileOpen).toHaveBeenCalledWith({
      path: "src/App.tsx",
      status: "ready",
      preview: expect.objectContaining({
        kind: "code",
        language: "typescript",
      }),
    })
  })
})

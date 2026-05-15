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
  it("renders descendants directly under their parent when entries are breadth-first", () => {
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            {
              path: "README.md",
              name: "README.md",
              type: "file",
              sizeBytes: 20,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 1,
            },
            {
              path: ".agent-state",
              name: ".agent-state",
              type: "directory",
              sizeBytes: 0,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 1,
            },
            {
              path: ".agent-state/codex",
              name: "codex",
              type: "directory",
              sizeBytes: 0,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 2,
            },
            {
              path: ".agent-state/session.json",
              name: "session.json",
              type: "file",
              sizeBytes: 20,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 2,
            },
            {
              path: ".agent-state/codex/auth.json",
              name: "auth.json",
              type: "file",
              sizeBytes: 20,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 3,
            },
          ],
        }}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: ".agent-state" }))
    fireEvent.click(screen.getByRole("button", { name: "codex" }))

    const labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
      .filter(Boolean)
    expect(labels.indexOf("codex")).toBeLessThan(labels.indexOf("auth.json"))
    expect(labels.indexOf("auth.json")).toBeLessThan(labels.indexOf("session.json"))
  })

  it("toggles directory descendants when clicking a folder", () => {
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "src/App.tsx", name: "App.tsx", type: "file", sizeBytes: 30, modifiedAt: "2026-05-08T00:00:00Z", depth: 2 },
            { path: "README.md", name: "README.md", type: "file", sizeBytes: 20, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
          ],
        }}
        onRefresh={() => {}}
      />,
    )

    expect(screen.queryByRole("button", { name: "App.tsx" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "src" }))
    expect(screen.getByRole("button", { name: "App.tsx" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "README.md" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "src" }))
    expect(screen.queryByRole("button", { name: "App.tsx" })).not.toBeInTheDocument()
  })

  it("shows folders before files at each level", () => {
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "README.md", name: "README.md", type: "file", sizeBytes: 20, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: ".agent-state", name: ".agent-state", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            {
              path: ".agent-state/session.json",
              name: "session.json",
              type: "file",
              sizeBytes: 20,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 2,
            },
            {
              path: ".agent-state/runtime-configs",
              name: "runtime-configs",
              type: "directory",
              sizeBytes: 0,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 2,
            },
          ],
        }}
        onRefresh={() => {}}
      />,
    )

    let labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
      .filter(Boolean)
    expect(labels.indexOf(".agent-state")).toBeLessThan(labels.indexOf("README.md"))
    expect(labels.indexOf("src")).toBeLessThan(labels.indexOf("README.md"))

    fireEvent.click(screen.getByRole("button", { name: ".agent-state" }))
    labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
      .filter(Boolean)
    expect(labels.indexOf("runtime-configs")).toBeLessThan(labels.indexOf("session.json"))
  })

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
        showHiddenFiles
        onFileOpen={onFileOpen}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "src" }))
    fireEvent.click(screen.getByRole("button", { name: "App.tsx" }))

    await waitFor(() => {
      expect(mocks.previewWorkspaceFile).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "src/App.tsx",
        showHiddenFiles: true,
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

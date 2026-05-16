import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { WorkspaceFilePreview } from "@/lib/api/agent-dialog-client"
import { WorkspaceFilesPanel } from "@/components/files/workspace-files-panel"

const mocks = vi.hoisted(() => ({
  previewWorkspaceFile: vi.fn<() => Promise<WorkspaceFilePreview>>(),
  listWorkspaceFiles: vi.fn(),
}))

vi.mock("@/lib/api/agent-dialog-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/api/agent-dialog-client")>()
  return {
    ...original,
    listWorkspaceFiles: mocks.listWorkspaceFiles,
    previewWorkspaceFile: mocks.previewWorkspaceFile,
  }
})

describe("WorkspaceFilesPanel", () => {
  it("loads a directory level only when the user expands that directory", async () => {
    mocks.listWorkspaceFiles.mockResolvedValue({
      sessionId: "adlg_1",
      workspacePath: "/workspace/projects/project_1",
      directoryPath: "node_modules",
      entries: [
        {
          path: "node_modules/vite",
          name: "vite",
          type: "directory",
          sizeBytes: 0,
          modifiedAt: "2026-05-08T00:00:00Z",
          depth: 2,
        },
      ],
      refreshedAt: "2026-05-08T00:00:00Z",
      truncated: false,
    })

    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          directoryPath: "",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            {
              path: "node_modules",
              name: "node_modules",
              type: "directory",
              sizeBytes: 0,
              modifiedAt: "2026-05-08T00:00:00Z",
              depth: 1,
            },
          ],
          truncated: false,
        }}
        agentDialogBaseUrl="http://127.0.0.1:8787"
        agentDialogSessionId="adlg_1"
        onRefresh={() => {}}
      />,
    )

    expect(screen.queryByRole("button", { name: "vite" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "node_modules" }))

    await waitFor(() => {
      expect(mocks.listWorkspaceFiles).toHaveBeenCalledWith({
        agentDialogBaseUrl: "http://127.0.0.1:8787",
        agentDialogSessionId: "adlg_1",
        path: "node_modules",
        accessToken: undefined,
        showHiddenFiles: false,
      })
    })
    expect(await screen.findByRole("button", { name: "vite" })).toBeInTheDocument()
  })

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

  it("shows workspace mutation actions in the context menu", () => {
    const onCreateFile = vi.fn()
    const onReferencePath = vi.fn()
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "README.md", name: "README.md", type: "file", sizeBytes: 20, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
          ],
        }}
        onCreateFile={onCreateFile}
        onReferencePath={onReferencePath}
        onRefresh={() => {}}
      />,
    )

    fireEvent.contextMenu(screen.getByRole("button", { name: "src" }))

    expect(screen.getByRole("menuitem", { name: "引用到对话" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "新建文件" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "上传" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "删除" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("menuitem", { name: "新建文件" }))
    expect(screen.getByRole("textbox", { name: "新建文件名" })).toBeInTheDocument()
  })

  it("keeps protected runtime directories read-only in the web context menu", () => {
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: ".agent-state", name: ".agent-state", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: ".skills", name: ".skills", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
          ],
        }}
        onRefresh={() => {}}
      />,
    )

    fireEvent.contextMenu(screen.getByRole("button", { name: ".agent-state" }))

    expect(screen.getByRole("menuitem", { name: "引用到对话" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "复制路径" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "新建文件" })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "新建文件夹" })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "上传" })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "重命名" })).not.toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "删除" })).not.toBeInTheDocument()
  })

  it("creates files from an inline naming row instead of a browser prompt", () => {
    const onCreateFile = vi.fn()
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "src", name: "src", type: "directory", sizeBytes: 0, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
            { path: "README.md", name: "README.md", type: "file", sizeBytes: 20, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
          ],
        }}
        onCreateFile={onCreateFile}
        onRefresh={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "新建文件" }))
    const input = screen.getByRole("textbox", { name: "新建文件名" })
    fireEvent.change(input, { target: { value: "notes.md" } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(onCreateFile).toHaveBeenCalledWith("", "notes.md")
  })

  it("shows root creation actions when right-clicking empty space in the file tree", () => {
    const onCreateDirectory = vi.fn()
    render(
      <WorkspaceFilesPanel
        files={{
          sessionId: "adlg_1",
          workspacePath: "/workspace/projects/project_1",
          refreshedAt: "2026-05-08T00:00:00Z",
          entries: [
            { path: "README.md", name: "README.md", type: "file", sizeBytes: 20, modifiedAt: "2026-05-08T00:00:00Z", depth: 1 },
          ],
        }}
        onCreateDirectory={onCreateDirectory}
        onRefresh={() => {}}
      />,
    )

    fireEvent.contextMenu(screen.getByTestId("workspace-file-tree"))

    expect(screen.getByRole("menuitem", { name: "新建文件" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "新建文件夹" })).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "上传" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "删除" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("menuitem", { name: "新建文件夹" }))
    const input = screen.getByRole("textbox", { name: "新建文件夹名" })
    fireEvent.change(input, { target: { value: "docs" } })
    fireEvent.keyDown(input, { key: "Enter" })

    expect(onCreateDirectory).toHaveBeenCalledWith("", "docs")
  })
})

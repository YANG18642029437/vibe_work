import { render, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ProjectWorkspacePage } from "@/pages/project-workspace-page"

const mocks = vi.hoisted(() => ({
  filesRefetch: vi.fn(() => Promise.resolve()),
  changesRefetch: vi.fn(() => Promise.resolve()),
}))

vi.mock("@/hooks/use-project-workspace-session", () => ({
  useProjectWorkspaceSession: () => ({
    projectQuery: {
      data: {
        projectId: "project_1",
        name: "codex-cliproxy-smoke",
        provider: "codex",
        runnerMode: "codex_app_server",
      },
      isLoading: false,
    },
    runtimeQuery: {
      data: {
        project: {
          projectId: "project_1",
          name: "codex-cliproxy-smoke",
          provider: "codex",
          runnerMode: "codex_app_server",
        },
        sandbox: {
          sandboxStatus: "ready",
          agentDialogPublicBaseUrl: "http://agent-dialog.test",
        },
        runtimeAccess: {
          accessToken: null,
        },
      },
      isPending: false,
      isError: false,
      isSuccess: true,
      refetch: vi.fn(),
    },
    sessionQuery: {
      data: {
        project: {
          projectId: "project_1",
          name: "codex-cliproxy-smoke",
          provider: "codex",
          runnerMode: "codex_app_server",
        },
        session: {
          agentDialogSessionId: "adlg_test",
          provider: "codex",
          runnerMode: "codex_app_server",
        },
        sandbox: {
          sandboxStatus: "ready",
          agentDialogPublicBaseUrl: "http://agent-dialog.test",
        },
        runtimeAccess: {
          accessToken: null,
        },
      },
      isPending: false,
      isError: false,
      isSuccess: true,
    },
    filesQuery: {
      data: {
        workspacePath: "/workspace/projects/project_1",
        entries: [],
      },
      isFetching: false,
      refetch: mocks.filesRefetch,
    },
    previewQuery: {
      data: undefined,
      isFetching: false,
      refetch: vi.fn(),
    },
    changesQuery: {
      data: {
        changes: [],
      },
      refetch: mocks.changesRefetch,
    },
    sessionHistoryQuery: {
      data: {
        sessions: [],
      },
      refetch: vi.fn(),
    },
  }),
}))

vi.mock("@/hooks/use-agent-session-stream", () => ({
  useAgentSessionStream: () => ({
    changedFiles: [{ path: "README.md", changeType: "updated", source: "provider" }],
    connectionState: "open",
    processState: "idle",
    renderItems: [],
    messages: [],
    reasoningBlocks: [],
    tools: [],
    pendingApprovals: [],
    deferredMessages: [],
    availableModels: [],
  }),
}))

vi.mock("@/hooks/use-agent-provider-catalog", () => ({
  useAgentProviderCatalog: () => ({ data: { providers: [] } }),
}))

vi.mock("@/components/chat/agent-dialog-panel", () => ({
  AgentDialogPanel: () => <div data-testid="agent-dialog-panel" />,
}))

vi.mock("@/components/files/workspace-files-panel", () => ({
  WorkspaceFilesPanel: () => <div data-testid="workspace-files-panel" />,
}))

vi.mock("@/components/preview/runtime-preview-panel", () => ({
  RuntimePreviewPanel: () => <div data-testid="runtime-preview-panel" />,
}))

vi.mock("@/components/ui/resizable", () => ({
  ResizableHandle: () => <div data-testid="resizable-handle" />,
  ResizablePanel: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  ResizablePanelGroup: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

describe("ProjectWorkspacePage", () => {
  it("refreshes workspace files once for the same changed file snapshot", async () => {
    mocks.filesRefetch.mockClear()
    mocks.changesRefetch.mockClear()

    const view = renderWorkspacePage()

    await waitFor(() => {
      expect(mocks.filesRefetch).toHaveBeenCalledTimes(1)
      expect(mocks.changesRefetch).toHaveBeenCalledTimes(1)
    })

    view.rerender(workspacePageElement())
    await waitFor(() => {
      expect(mocks.filesRefetch).toHaveBeenCalledTimes(1)
      expect(mocks.changesRefetch).toHaveBeenCalledTimes(1)
    })
  })
})

function renderWorkspacePage() {
  return render(workspacePageElement())
}

function workspacePageElement() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/projects/project_1"]}>
        <Routes>
          <Route path="/projects/:projectId" element={<ProjectWorkspacePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

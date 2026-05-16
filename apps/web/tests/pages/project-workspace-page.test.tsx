import { fireEvent, render, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ProjectWorkspacePage } from "@/pages/project-workspace-page"

const mocks = vi.hoisted(() => ({
  filesRefetch: vi.fn(() => Promise.resolve()),
  changesRefetch: vi.fn(() => Promise.resolve()),
  previewRefetch: vi.fn(() => Promise.resolve()),
  runProfilesRefetch: vi.fn(() => Promise.resolve()),
  runtimePreviewPanelProps: [] as Array<{ previewTargets?: unknown[]; onRefresh?: () => void }>,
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
      refetch: mocks.previewRefetch,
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

vi.mock("@/hooks/use-agent-skills", () => ({
  useAgentSkills: () => ({
    skills: [],
    source: "control_plane",
    message: undefined,
    isLoading: false,
    isError: false,
    error: null,
    installSkill: vi.fn(),
    installingSkillCode: undefined,
    isInstalling: false,
  }),
}))

vi.mock("@/hooks/use-run-profiles", () => ({
  useRunProfiles: () => ({
    index: {
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: "2026-05-16T00:00:00.000Z",
      profiles: [
        {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: "apps/web",
          primaryPreview: true,
          startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
          ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200 },
          runMode: "manual",
        },
      ],
    },
    runtimeState: {
      schemaVersion: 1,
      updatedAt: "2026-05-16T00:00:00.000Z",
      profiles: {
        web: {
          profileId: "web",
          status: "running",
          updatedAt: "2026-05-16T00:00:00.000Z",
          url: "http://127.0.0.1:3000/",
          logs: [],
        },
      },
    },
    isFetching: false,
    isSaving: false,
    isStarting: false,
    isStopping: false,
    error: null,
    refetch: mocks.runProfilesRefetch,
    startProfile: vi.fn(),
    stopProfile: vi.fn(),
    saveProfiles: vi.fn(),
  }),
}))

vi.mock("@/components/chat/agent-dialog-panel", () => ({
  AgentDialogPanel: () => <div data-testid="agent-dialog-panel" />,
}))

vi.mock("@/components/files/workspace-files-panel", () => ({
  WorkspaceFilesPanel: () => <div data-testid="workspace-files-panel" />,
}))

vi.mock("@/components/preview/runtime-preview-panel", () => ({
  RuntimePreviewPanel: (props: { previewTargets?: unknown[]; onRefresh?: () => void }) => {
    mocks.runtimePreviewPanelProps.push(props)
    return (
      <button type="button" data-testid="runtime-preview-panel" onClick={props.onRefresh}>
        runtime preview
      </button>
    )
  },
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
    mocks.previewRefetch.mockClear()
    mocks.runProfilesRefetch.mockClear()
    mocks.runtimePreviewPanelProps.length = 0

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

  it("passes running preview targets and refreshes preview facts together", async () => {
    mocks.previewRefetch.mockClear()
    mocks.runProfilesRefetch.mockClear()
    mocks.runtimePreviewPanelProps.length = 0

    renderWorkspacePage()

    await waitFor(() => {
      expect(mocks.runtimePreviewPanelProps.at(-1)?.previewTargets).toEqual([
        expect.objectContaining({
          id: "run-profile:web",
          label: "Web 前端",
          url: "http://127.0.0.1:3000/",
          primary: true,
        }),
      ])
    })

    fireEvent.click(document.querySelector('[data-testid="runtime-preview-panel"]')!)

    await waitFor(() => {
      expect(mocks.previewRefetch).toHaveBeenCalledTimes(1)
      expect(mocks.runProfilesRefetch).toHaveBeenCalledTimes(1)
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

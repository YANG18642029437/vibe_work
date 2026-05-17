import { renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useProjectWorkspaceSession } from "@/hooks/use-project-workspace-session"
import { createAgentDialogSession } from "@/lib/api/agent-dialog-client"

const mocks = vi.hoisted(() => ({
  getBrowserClientId: vi.fn(() => "browser_test"),
  getProject: vi.fn(() =>
    Promise.resolve({
      projectId: "project_1",
      name: "Project 1",
      provider: "codex",
      runnerMode: "codex_app_server",
    }),
  ),
  createProjectRuntime: vi.fn(() =>
    Promise.resolve({
      project: {
        projectId: "project_1",
        name: "Project 1",
        provider: "codex",
        runnerMode: "codex_app_server",
      },
      sandbox: {
        sandboxStatus: "ready",
        agentDialogPublicBaseUrl: "http://agent-dialog.test",
        workspacePath: "/workspace/projects/project_1",
      },
      runtimeAccess: {
        accessToken: null,
      },
    }),
  ),
  getProjectPreview: vi.fn(() => Promise.resolve({ status: "not_started" })),
  createAgentDialogSession: vi.fn(() =>
    Promise.resolve({
      agentSessionId: "web_browser_test",
      agentDialogSessionId: "adlg_existing",
      externalSessionId: null,
      defaults: {
        model: "gpt-5.5",
        permissionMode: "acceptEdits",
        thinkingEnabled: true,
      },
      availableModels: ["gpt-5.5", "kimi-k2.6"],
      availableModelOptions: [
        { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" },
        { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
      ],
    }),
  ),
  listWorkspaceFiles: vi.fn(() => Promise.resolve({ workspacePath: "/workspace/projects/project_1", entries: [] })),
  listWorkspaceChanges: vi.fn(() => Promise.resolve({ sessionId: "adlg_existing", changes: [] })),
  listSessionMetadata: vi.fn(() => Promise.resolve({ sessions: [] })),
}))

vi.mock("@/lib/browser-client-id", () => ({
  getBrowserClientId: mocks.getBrowserClientId,
}))

vi.mock("@/lib/api/control-plane-client", () => ({
  getProject: mocks.getProject,
  createProjectRuntime: mocks.createProjectRuntime,
  getProjectPreview: mocks.getProjectPreview,
}))

vi.mock("@/lib/api/agent-dialog-client", () => ({
  createAgentDialogSession: mocks.createAgentDialogSession,
  listWorkspaceFiles: mocks.listWorkspaceFiles,
  listWorkspaceChanges: mocks.listWorkspaceChanges,
  listSessionMetadata: mocks.listSessionMetadata,
}))

describe("useProjectWorkspaceSession", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("asks agent-dialog to restore existing workspace session when entering the workbench", async () => {
    renderHook(() => useProjectWorkspaceSession("project_1"), {
      wrapper: ({ children }) => <QueryWrapper>{children}</QueryWrapper>,
    })

    await waitFor(() => {
      expect(createAgentDialogSession).toHaveBeenCalled()
    })

    expect(createAgentDialogSession).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "project_1",
        agentSessionId: "web_browser_test",
        restorePolicy: "restore_or_create",
      }),
    )
  })

  it("passes hidden file visibility to workspace file listing", async () => {
    renderHook(() => useProjectWorkspaceSession("project_1", { showHiddenFiles: true }), {
      wrapper: ({ children }) => <QueryWrapper>{children}</QueryWrapper>,
    })

    await waitFor(() => {
      expect(mocks.listWorkspaceFiles).toHaveBeenCalledWith(
        expect.objectContaining({
          agentDialogSessionId: "adlg_existing",
          showHiddenFiles: true,
        }),
      )
    })
  })

  it("keeps structured model options from agent-dialog session metadata", async () => {
    const { result } = renderHook(() => useProjectWorkspaceSession("project_1"), {
      wrapper: ({ children }) => <QueryWrapper>{children}</QueryWrapper>,
    })

    await waitFor(() => {
      expect(result.current.sessionQuery.data?.session.availableModelOptions?.[1]?.label).toBe("Kimi K2.6")
    })
  })

  it("retries agent-dialog session creation while the sandbox process is still starting", async () => {
    mocks.createAgentDialogSession
      .mockRejectedValueOnce(new Error("agent-dialog session 创建失败：HTTP 502"))
      .mockResolvedValueOnce({
        agentSessionId: "web_browser_test",
        agentDialogSessionId: "adlg_retried",
        externalSessionId: null,
        defaults: {
          model: "gpt-5.5",
          permissionMode: "acceptEdits",
          thinkingEnabled: true,
        },
        availableModels: ["gpt-5.5", "kimi-k2.6"],
        availableModelOptions: [
          { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2.6", label: "Kimi K2.6", provider: "codex", runnerMode: "codex_app_server" },
        ],
      })

    renderHook(() => useProjectWorkspaceSession("project_1"), {
      wrapper: ({ children }) => <QueryWrapper>{children}</QueryWrapper>,
    })

    await waitFor(
      () => {
        expect(mocks.createAgentDialogSession).toHaveBeenCalledTimes(2)
      },
      { timeout: 3000 },
    )
  })
})

function QueryWrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

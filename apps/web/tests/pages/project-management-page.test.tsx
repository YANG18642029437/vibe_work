import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ProjectManagementPage } from "@/pages/project-management-page"

describe("ProjectManagementPage", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it("renders project cards from control-plane list API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [
            {
              projectId: "project_1",
              name: "数据助手网站",
              description: "数据处理 Web 版本",
              provider: "codex",
              runnerMode: "codex_app_server",
              projectStatus: "active",
              sandboxStatus: "not_started",
              lastError: null,
              lastEditedAt: "2026-05-07T10:00:00Z",
            },
          ],
        }),
      ),
    )

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ProjectManagementPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText("数据助手网站")).toBeInTheDocument()
    expect(screen.getByText("未启动")).toBeInTheDocument()
    expect(screen.getByText("codex")).toBeInTheDocument()
  })

  it("keeps static provider options when provider catalog is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          items: [],
        }),
      ),
    )

    renderPage()

    fireEvent.click(await screen.findByRole("button", { name: "新增项目" }))

    expect(screen.getByText("Codex")).toBeInTheDocument()
    expect(screen.getByText("Claude")).toBeInTheDocument()
  })

  it("disables unavailable providers when provider catalog is available", async () => {
    vi.stubEnv("VITE_AGENT_DIALOG_BASE_URL", "http://agent-dialog.test")
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url === "http://agent-dialog.test/v1/providers") {
          return Response.json({
            providers: [
              {
                id: "codex",
                displayName: "Codex",
                enabled: true,
                statusMessage: null,
              },
              {
                id: "claude",
                displayName: "Claude",
                enabled: false,
                statusMessage: "Anthropic gateway token is not configured",
              },
            ],
          })
        }
        return Response.json({
          items: [],
        })
      })
    vi.stubGlobal("fetch", fetchMock)

    renderPage()

    await screen.findByText("项目开发")
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("http://agent-dialog.test/v1/providers", {})
    })
    fireEvent.click(await screen.findByRole("button", { name: "新增项目" }))

    const claudeOption = (await screen.findByText("Anthropic gateway token is not configured")).closest("button")
    expect(claudeOption).toBeDisabled()
  })
})

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ProjectManagementPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

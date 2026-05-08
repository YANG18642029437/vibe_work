import { render, screen } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ProjectManagementPage } from "./project-management-page"

describe("ProjectManagementPage", () => {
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
})

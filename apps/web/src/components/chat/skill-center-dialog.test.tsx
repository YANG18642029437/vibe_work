import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { SkillCenterDialog } from "./skill-center-dialog"

describe("SkillCenterDialog", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("renders filters, skill rows, badges and status buttons", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        source: "control_plane",
        skills: [
          {
            skillCode: "project-memory-manager",
            displayName: "Project Memory Manager",
            description: "维护项目记忆文档的官方 Skill",
            sourceType: "official",
            category: { categoryCode: "development_feature", displayName: "开发功能" },
            latestVersionName: "0.1.0",
            installed: true,
            installedVersionName: "0.1.0",
            updateAvailable: false,
            installStatus: "installed",
          },
          {
            skillCode: "github-service",
            displayName: "GitHub Service",
            description: "连接 GitHub 仓库和 Issue",
            sourceType: "community",
            category: { categoryCode: "integration_service", displayName: "集成服务" },
            latestVersionName: "0.2.0",
            installed: true,
            installedVersionName: "0.1.0",
            updateAvailable: true,
            installStatus: "update_available",
          },
        ],
      }),
    } as Response)

    renderWithClient(
      <SkillCenterDialog
        open
        onOpenChange={() => undefined}
        agentDialogBaseUrl="http://agent-dialog.test"
        agentDialogSessionId="adlg_1"
      />,
    )

    expect(await screen.findByText("技能列表")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "全部来源" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "官方" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "社区" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "全部分类" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "集成服务" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "开发功能" })).toBeInTheDocument()

    const memoryRow = await screen.findByTestId("skill-row-project-memory-manager")
    expect(within(memoryRow).getByText("官方")).toBeInTheDocument()
    expect(within(memoryRow).getByText("开发功能")).toBeInTheDocument()
    expect(within(memoryRow).getByText("0.1.0")).toBeInTheDocument()
    expect(within(memoryRow).getByRole("button", { name: "已添加" })).toBeDisabled()

    const githubRow = await screen.findByTestId("skill-row-github-service")
    expect(within(githubRow).getByText("社区")).toBeInTheDocument()
    expect(within(githubRow).getByText("集成服务")).toBeInTheDocument()
    expect(within(githubRow).getByRole("button", { name: "可更新" })).toBeEnabled()
  })
})

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

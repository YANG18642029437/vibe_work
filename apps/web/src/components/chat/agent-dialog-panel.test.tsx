import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { initialSessionRuntimeState } from "@/lib/agent-events/event-reducer"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import { AgentDialogPanel } from "./agent-dialog-panel"

vi.mock("@/lib/api/agent-dialog-client", () => ({
  sendAgentMessage: vi.fn(),
}))

describe("AgentDialogPanel", () => {
  it("shows runtime waiting, reasoning, and context usage", () => {
    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "running",
          waitingForAssistant: true,
          model: "gpt-5.5",
          contextUsage: {
            usedTokens: 1200,
            totalTokens: 8000,
            remainingTokens: 6800,
            remainingPercent: 85,
            source: "provider",
          },
          reasoningBlocks: [
            {
              id: "reasoning-run_1",
              runId: "run_1",
              text: "分析项目结构",
              streaming: true,
            },
          ],
        }}
      />,
    )

    expect(screen.getByText("正在思考")).toBeInTheDocument()
    expect(screen.getByText("85% remaining")).toBeInTheDocument()
    expect(screen.getByText("分析项目结构")).toBeInTheDocument()
    expect(screen.getByLabelText("权限模式快捷切换")).toBeInTheDocument()
    expect(screen.getByLabelText("工具与 slash 命令")).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText("工具与 slash 命令"))
    expect(screen.getByLabelText("模型选择")).toBeInTheDocument()
    expect(screen.getAllByText("gpt-5.5").length).toBeGreaterThan(0)
  })
})

const sessionView: ProjectSessionView = {
  project: {
    projectId: "project_1",
    name: "数据助手网站",
    provider: "codex",
    runnerMode: "codex_app_server",
    status: "active",
  },
  session: {
    agentSessionId: "agent_1",
    agentDialogSessionId: "adlg_1",
    provider: "codex",
    runnerMode: "codex_app_server",
    sessionStatus: "ready",
    lastActiveAt: "2026-05-08T00:00:00Z",
  },
  sandbox: {
    opensandboxId: "sandbox_1",
    sandboxStatus: "ready",
    workspacePath: "/workspace/projects/project_1",
    agentDialogPublicBaseUrl: "http://127.0.0.1:8787",
    expiresAt: "2026-05-08T01:00:00Z",
  },
  runtimeDefaults: {
    model: "default",
    permissionMode: "acceptEdits",
    thinkingEnabled: true,
  },
  capabilities: {
    supportsInterrupt: true,
    supportsApproval: true,
    supportsReasoning: true,
    supportsAttachments: true,
    supportsSlashTools: true,
  },
  runtimeAccess: {
    authMode: "none",
  },
  browserLease: {
    browserClientId: "browser_1",
    replacedPrevious: false,
  },
}

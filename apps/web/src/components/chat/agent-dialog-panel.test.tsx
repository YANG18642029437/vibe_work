import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { initialSessionRuntimeState } from "@/lib/agent-events/event-reducer"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import { AgentDialogPanel } from "./agent-dialog-panel"

const { setAgentPermissionModeMock } = vi.hoisted(() => ({
  setAgentPermissionModeMock: vi.fn(),
}))

vi.mock("@/lib/api/agent-dialog-client", () => ({
  sendAgentMessage: vi.fn(),
  resolveApproval: vi.fn(),
  interruptAgentRun: vi.fn(),
  setAgentPermissionMode: setAgentPermissionModeMock,
}))

describe("AgentDialogPanel", () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: vi.fn(),
      writable: true,
    })
  })

  it("renders render-item pipeline blocks including fallback unknown item", () => {
    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "running",
          waitingForAssistant: true,
          renderItems: [
            {
              id: "thinking-1",
              type: "thinking",
              text: "分析项目结构",
              runId: "run_1",
              timestamp: "2026-05-09T00:00:01.000Z",
              streaming: true,
            },
            {
              id: "tool-call-1",
              type: "tool_call",
              toolCallId: "tool_1",
              name: "exec_command",
              input: { cmd: "ls" },
              status: "completed",
              runId: "run_1",
              timestamp: "2026-05-09T00:00:02.000Z",
            },
            {
              id: "tool-result-1",
              type: "tool_result",
              toolCallId: "tool_1",
              name: "exec_command",
              output: "README.md",
              runId: "run_1",
              timestamp: "2026-05-09T00:00:03.000Z",
            },
            {
              id: "unknown-1",
              type: "unknown",
              eventType: "vendor.custom",
              rawPayload: { foo: "bar" },
              timestamp: "2026-05-09T00:00:04.000Z",
            },
          ],
          contextUsage: {
            usedTokens: 1200,
            totalTokens: 8000,
            remainingTokens: 6800,
            remainingPercent: 85,
            source: "provider",
          },
          slashCommands: ["/help"],
        }}
      />,
    )

    expect(screen.queryByText("正在思考")).not.toBeInTheDocument()
    expect(screen.getByText("Thinking...")).toBeInTheDocument()
    expect(screen.getByText("Ruminating...")).toBeInTheDocument()
    expect(screen.getByText("exec_command")).toBeInTheDocument()
    expect(screen.getAllByText("README.md").length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText("未知事件：vendor.custom")).toBeInTheDocument()
    expect(screen.getByText("85%")).toBeInTheDocument()
  })

  it("shows queue button while running with input, and stop button when input is empty", () => {
    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "running",
        }}
      />,
    )

    const composer = screen.getByPlaceholderText("加入一条排队消息...")
    fireEvent.change(composer, { target: { value: "继续执行" } })
    expect(screen.getByRole("button", { name: "加入队列" })).toBeInTheDocument()

    fireEvent.change(composer, { target: { value: "" } })
    expect(screen.getByRole("button", { name: "中断运行" })).toBeInTheDocument()
  })

  it("calls mode API when switching permission mode", async () => {
    setAgentPermissionModeMock.mockResolvedValueOnce({
      permissionMode: "plan",
      modeVersion: 2,
    })

    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "idle",
        }}
      />,
    )

    fireEvent.click(screen.getByLabelText("权限模式快捷切换"))
    fireEvent.click(screen.getByRole("option", { name: "计划模式" }))

    await waitFor(() => {
      expect(setAgentPermissionModeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          permissionMode: "plan",
          agentDialogSessionId: "adlg_1",
        }),
      )
    })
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

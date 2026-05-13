import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render as rtlRender, screen, waitFor } from "@testing-library/react"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { ReactElement } from "react"
import { initialSessionRuntimeState } from "@/lib/agent-events/event-reducer"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import { AgentDialogPanel } from "@/components/chat/agent-dialog-panel"

const {
  sendAgentMessageMock,
  resolveApprovalMock,
  setAgentPermissionModeMock,
  setAgentModelMock,
  uploadSessionFilesMock,
  getProcessQueueMock,
  cancelQueuedRunMock,
} =
  vi.hoisted(() => ({
    sendAgentMessageMock: vi.fn(),
    resolveApprovalMock: vi.fn(),
    setAgentPermissionModeMock: vi.fn(),
    setAgentModelMock: vi.fn(),
    uploadSessionFilesMock: vi.fn(),
    getProcessQueueMock: vi.fn(),
    cancelQueuedRunMock: vi.fn(),
  }))

vi.mock("@/lib/api/agent-dialog-client", () => ({
  sendAgentMessage: sendAgentMessageMock,
  resolveApproval: resolveApprovalMock,
  interruptAgentRun: vi.fn(),
  setAgentPermissionMode: setAgentPermissionModeMock,
  setAgentModel: setAgentModelMock,
  uploadSessionFiles: uploadSessionFilesMock,
  getProcessQueue: getProcessQueueMock,
  cancelQueuedRun: cancelQueuedRunMock,
}))

function render(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })
  return rtlRender(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

describe("AgentDialogPanel", () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: vi.fn(),
      writable: true,
    })
  })

  beforeEach(() => {
    sendAgentMessageMock.mockReset()
    resolveApprovalMock.mockReset()
    setAgentPermissionModeMock.mockReset()
    setAgentModelMock.mockReset()
    uploadSessionFilesMock.mockReset()
    getProcessQueueMock.mockReset()
    cancelQueuedRunMock.mockReset()
    getProcessQueueMock.mockResolvedValue(emptyQueue)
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
            usedPercent: 15,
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
    expect(screen.getByText("15%")).toBeInTheDocument()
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

  it("shows process queue state and cancels queued run", async () => {
    getProcessQueueMock.mockResolvedValueOnce({
      ...emptyQueue,
      processState: "running",
      activeRun: {
        runId: "run_a",
        messageId: "msg_a",
        status: "running",
        startedAt: "2026-05-11T12:00:00.000Z",
      },
      queuedCount: 1,
      queuedMessages: [
        {
          runId: "run_b",
          messageId: "msg_b",
          textPreview: "继续创建 test 文件夹",
          status: "queued",
          queuedAt: "2026-05-11T12:01:00.000Z",
          position: 0,
        },
      ],
      updatedAt: "2026-05-11T12:01:00.000Z",
    })
    cancelQueuedRunMock.mockResolvedValueOnce({
      cancelled: true,
      runId: "run_b",
    })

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

    expect(await screen.findByText("排队 1")).toBeInTheDocument()
    expect(screen.getByText("#1 继续创建 test 文件夹")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "取消排队 run_b" }))

    await waitFor(() => {
      expect(cancelQueuedRunMock).toHaveBeenCalledWith(
        expect.objectContaining({
          agentDialogSessionId: "adlg_1",
          runId: "run_b",
        }),
      )
    })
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

  it("calls model API when switching model from slash menu", async () => {
    setAgentModelMock.mockResolvedValueOnce({
      model: "gpt-5.4",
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

    fireEvent.click(screen.getByLabelText("工具与 slash 命令"))
    fireEvent.click(screen.getByLabelText("模型选择"))
    fireEvent.click(screen.getByRole("option", { name: "gpt-5.4" }))

    await waitFor(() => {
      expect(setAgentModelMock).toHaveBeenCalledWith(
        expect.objectContaining({
          agentDialogSessionId: "adlg_1",
          model: "gpt-5.4",
        }),
      )
    })
  })

  it("resolves approval with approve_accept_edits when shortcut button is clicked", async () => {
    resolveApprovalMock.mockResolvedValueOnce({
      accepted: true,
      approvalId: "appr_1",
      decision: "approve_accept_edits",
      permissionMode: "acceptEdits",
      modeVersion: 3,
    })

    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "waiting_approval",
          permissionMode: "default",
          pendingApprovals: [
            {
              id: "appr_1",
              title: "需要确认",
              body: "是否继续执行",
            },
          ],
        }}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "批准并改为自动编辑" }))

    await waitFor(() => {
      expect(resolveApprovalMock).toHaveBeenCalledWith(
        expect.objectContaining({
          approvalId: "appr_1",
          decision: "approve_accept_edits",
          agentDialogSessionId: "adlg_1",
        }),
      )
    })
  })

  it("disables thinking controls when provider catalog marks thinking unsupported", () => {
    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        providerCapabilities={{
          approval: true,
          interrupt: true,
          thinking: false,
          dynamicModel: true,
          slashCommands: false,
          attachments: false,
        }}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "idle",
        }}
      />,
    )

    expect(screen.getByLabelText("思考模式")).toBeDisabled()
  })

  it("uploads selected files and sends uploaded attachments with the message", async () => {
    uploadSessionFilesMock.mockResolvedValueOnce({
      sessionId: "adlg_1",
      uploads: [
        {
          uploadId: "upload_demo",
          fileName: "requirements.md",
          mimeType: "text/markdown",
          sizeBytes: 15,
          sha256: "abc",
          storage: {
            kind: "agent_state",
            relativePath: "uploads/upload_demo/requirements.md",
          },
          createdAt: "2026-05-11T12:00:00.000Z",
        },
      ],
    })
    sendAgentMessageMock.mockResolvedValueOnce({
      accepted: true,
      queuedPosition: 0,
    })

    render(
      <AgentDialogPanel
        sessionView={sessionView}
        connecting={false}
        providerCapabilities={{
          approval: true,
          interrupt: true,
          thinking: true,
          dynamicModel: true,
          slashCommands: false,
          attachments: true,
        }}
        runtimeState={{
          ...initialSessionRuntimeState,
          connectionState: "connected",
          processState: "idle",
        }}
      />,
    )

    const fileInput = screen.getByLabelText("选择附件") as HTMLInputElement
    const file = new File(["# Requirements\n"], "requirements.md", { type: "text/markdown" })
    fireEvent.change(fileInput, { target: { files: [file] } })

    expect(await screen.findByText("requirements.md")).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText("发送一条消息以恢复会话..."), {
      target: { value: "请读取附件" },
    })
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }))

    await waitFor(() => {
      expect(uploadSessionFilesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          agentDialogSessionId: "adlg_1",
          files: [file],
        }),
      )
      expect(sendAgentMessageMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.objectContaining({
            input: expect.objectContaining({
              attachments: [
                expect.objectContaining({
                  uploadId: "upload_demo",
                  fileName: "requirements.md",
                }),
              ],
            }),
          }),
        }),
      )
    })
  })
})

const emptyQueue = {
  processState: "idle",
  activeRun: null,
  queuedCount: 0,
  queuedMessages: [],
  lastRun: null,
  updatedAt: "2026-05-11T12:00:00.000Z",
}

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

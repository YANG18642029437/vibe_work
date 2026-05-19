import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { WorkspacePreviewSettingsPanel } from "./workspace-preview-settings-panel"
import type { RunProfileIndex, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

const index: RunProfileIndex = {
  schemaVersion: 1,
  generatedBy: "vibe-work-workspace-preview",
  updatedAt: "2026-05-15T00:00:00.000Z",
  profiles: [
    {
      profileId: "web",
      name: "Web 前端",
      type: "frontend",
      cwd: "apps/web",
      primaryPreview: true,
      runtimeRequirements: { node: "20", packageManager: "pnpm", systemPackages: [] },
      startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
      ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
      healthCheck: { type: "http", url: "http://127.0.0.1:3000/", expectedStatus: 200 },
      runMode: "manual",
    },
  ],
}

const runtimeState: RunProfileRuntimeState = {
  schemaVersion: 1,
  updatedAt: "2026-05-15T00:00:00.000Z",
  profiles: {
    web: {
      profileId: "web",
      status: "running",
      pid: 123,
      updatedAt: "2026-05-15T00:00:00.000Z",
      url: "http://127.0.0.1:3000/",
      logs: ["ready"],
    },
  },
}

describe("WorkspacePreviewSettingsPanel", () => {
  it("renders run profile configuration and status actions", () => {
    const onSaveProfile = vi.fn()
    const onStartProfile = vi.fn()
    const onAskAiDiagnose = vi.fn()

    render(
      <WorkspacePreviewSettingsPanel
        index={index}
        runtimeState={runtimeState}
        onSaveProfile={onSaveProfile}
        onStartProfile={onStartProfile}
        onAskAiAnalyze={() => {}}
        onAskAiDiagnose={onAskAiDiagnose}
      />,
    )

    expect(screen.getAllByText("Web 前端").length).toBeGreaterThan(0)
    expect(screen.getByDisplayValue("apps/web")).toBeInTheDocument()
    expect(screen.getByDisplayValue("pnpm dev --host 0.0.0.0 --port 3000")).toBeInTheDocument()
    expect(screen.queryByText("运行环境")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Java")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Python")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Go")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("环境变量名 1")).not.toBeInTheDocument()
    expect(screen.getByText("内部地址")).toBeInTheDocument()
    expect(screen.getByText("http://127.0.0.1:3000/")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "保存 Profile" }))
    expect(onSaveProfile).toHaveBeenCalledWith(expect.objectContaining({ profileId: "web" }))

    fireEvent.click(screen.getByRole("button", { name: "启动 Profile" }))
    expect(onStartProfile).toHaveBeenCalledWith("web")

    fireEvent.click(screen.getByRole("button", { name: "让 AI 诊断" }))
    expect(onAskAiDiagnose).toHaveBeenCalledWith("web")
  })

  it("shows both internal and external preview links for sandbox run profiles", () => {
    render(
      <WorkspacePreviewSettingsPanel
        index={index}
        runtimeState={runtimeState}
        agentDialogBaseUrl="/opensandbox/sandboxes/sandbox-1/proxy/8787"
        previewHost="127.0.0.1:31080"
        previewProtocol="http:"
        onSaveProfile={() => {}}
        onStartProfile={() => {}}
        onAskAiAnalyze={() => {}}
        onAskAiDiagnose={() => {}}
      />,
    )

    expect(screen.getByText("内部地址")).toBeInTheDocument()
    expect(screen.getByText("外部访问")).toBeInTheDocument()
    expect(screen.getByText("http://127.0.0.1:3000/")).toBeInTheDocument()
    expect(screen.getByText("http://vw-sandbox-1-p3000.localhost:31080/")).toBeInTheDocument()
  })

  it("adds a custom profile and saves manually entered environment variables", () => {
    const onSaveProfile = vi.fn()

    render(
      <WorkspacePreviewSettingsPanel
        index={{ ...index, profiles: [] }}
        runtimeState={{ schemaVersion: 1, updatedAt: index.updatedAt, profiles: {} }}
        onSaveProfile={onSaveProfile}
        onStartProfile={() => {}}
        onAskAiAnalyze={() => {}}
        onAskAiDiagnose={() => {}}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "添加自定义 Profile" }))

    expect(screen.getByDisplayValue("自定义 Profile")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("类型"), { target: { value: "backend" } })
    fireEvent.change(screen.getByLabelText("运行模式"), { target: { value: "long_running" } })
    fireEvent.change(screen.getByLabelText("协议"), { target: { value: "http" } })
    expect(screen.queryByLabelText("环境变量名 1")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "添加 JAVA_HOME" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "添加 GOROOT" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "添加 PYENV_VERSION" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "添加 PATH" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "添加变量" }))
    fireEvent.change(screen.getByLabelText("环境变量名 1"), {
      target: { value: "JAVA_HOME" },
    })
    fireEvent.change(screen.getByLabelText("环境变量值 1"), {
      target: { value: "/Users/yangyongxiang/Desktop/dev/java21" },
    })

    fireEvent.click(screen.getByRole("button", { name: "保存 Profile" }))

    expect(onSaveProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "backend",
        runMode: "long_running",
        env: [
          expect.objectContaining({
            name: "JAVA_HOME",
            value: "/Users/yangyongxiang/Desktop/dev/java21",
          }),
        ],
      }),
    )
  })
})

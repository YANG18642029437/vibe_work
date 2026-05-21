import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { LocalIntranetPanel } from "./local-intranet-panel"

describe("LocalIntranetPanel", () => {
  it("renders disabled empty state and action buttons", () => {
    const onCreateLease = vi.fn()
    const onAskAiConfigure = vi.fn()

    render(<LocalIntranetPanel onCreateLease={onCreateLease} onAskAiConfigure={onAskAiConfigure} />)

    expect(screen.getByText("内网穿透配置")).toBeInTheDocument()
    expect(screen.getByText("状态：未启用")).toBeInTheDocument()
    expect(screen.getByText("尚未配置允许访问的内网 API。")).toBeInTheDocument()
    expect(screen.getByText("还没有通过本机内网能力发起请求。")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "生成 Pairing Code" }))
    expect(onCreateLease).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "让 AI 帮我配置" }))
    expect(onAskAiConfigure).toHaveBeenCalledTimes(1)
  })

  it("renders CLI install and usage guide from skill-provided content", () => {
    render(
      <LocalIntranetPanel
        guide={{
          schemaVersion: 1,
          source: "skill",
          cliInstall: {
            title: "CLI 安装指引",
            description: "在当前电脑准备 vibe-work CLI。",
            steps: ["构建 release 产物", "把 vibe-work 放入 PATH"],
            commands: ["cargo build --manifest-path apps/vibe-work-cli/Cargo.toml --release"],
          },
          usage: {
            title: "使用指引",
            description: "启动 CLI 连接当前 agent-dialog。",
            steps: ["生成 Lease", "复制 WebSocket URL", "保持终端运行"],
            commands: ["vibe-work local-intranet connect --websocket-url \"<ws-url>\""],
          },
        }}
      />,
    )

    expect(screen.getByText("CLI 安装指引")).toBeInTheDocument()
    expect(screen.getByText("把 vibe-work 放入 PATH")).toBeInTheDocument()
    expect(screen.getByText("cargo build --manifest-path apps/vibe-work-cli/Cargo.toml --release")).toBeInTheDocument()
    expect(screen.getByText("使用指引")).toBeInTheDocument()
    expect(screen.getByText("复制 WebSocket URL")).toBeInTheDocument()
    expect(screen.getByText('vibe-work local-intranet connect --websocket-url "<ws-url>"')).toBeInTheDocument()
  })
})

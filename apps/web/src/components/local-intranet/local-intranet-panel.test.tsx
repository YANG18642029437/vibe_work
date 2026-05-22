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

    fireEvent.click(screen.getByRole("button", { name: "生成连接命令" }))
    expect(onCreateLease).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "让 AI 帮我配置" }))
    expect(onAskAiConfigure).toHaveBeenCalledTimes(1)
  })

  it("saves host and port targets as broad allowlist entries", () => {
    const onSaveAllowlist = vi.fn()

    render(<LocalIntranetPanel onSaveAllowlist={onSaveAllowlist} />)

    fireEvent.click(screen.getByRole("button", { name: "添加规则" }))
    fireEvent.change(screen.getByLabelText("域名或 IP 1"), { target: { value: "intranet.company.local" } })
    fireEvent.change(screen.getByLabelText("端口（可选） 1"), { target: { value: "8443" } })

    fireEvent.click(screen.getByRole("button", { name: "保存 Allowlist" }))

    expect(onSaveAllowlist).toHaveBeenCalledWith([
      {
        id: "target_intranet_company_local_8443_http",
        protocol: "http",
        host: "intranet.company.local",
        port: 8443,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
      {
        id: "target_intranet_company_local_8443_https",
        protocol: "https",
        host: "intranet.company.local",
        port: 8443,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
    ])
    expect(screen.queryByLabelText("路径前缀 1")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Methods 1")).not.toBeInTheDocument()
  })

  it("uses standard HTTP and HTTPS ports when port is empty", () => {
    const onSaveAllowlist = vi.fn()

    render(<LocalIntranetPanel onSaveAllowlist={onSaveAllowlist} />)

    fireEvent.click(screen.getByRole("button", { name: "添加规则" }))
    fireEvent.change(screen.getByLabelText("域名或 IP 1"), { target: { value: "intranet.company.local" } })

    fireEvent.click(screen.getByRole("button", { name: "保存 Allowlist" }))

    expect(onSaveAllowlist).toHaveBeenCalledWith([
      {
        id: "target_intranet_company_local_http_80",
        protocol: "http",
        host: "intranet.company.local",
        port: 80,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
      {
        id: "target_intranet_company_local_https_443",
        protocol: "https",
        host: "intranet.company.local",
        port: 443,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
    ])
    expect(screen.getByLabelText("端口（可选） 1")).toHaveValue("")
  })

  it("normalizes pasted URLs before saving allowlist entries", () => {
    const onSaveAllowlist = vi.fn()

    render(<LocalIntranetPanel onSaveAllowlist={onSaveAllowlist} />)

    fireEvent.click(screen.getByRole("button", { name: "添加规则" }))
    fireEvent.change(screen.getByLabelText("域名或 IP 1"), { target: { value: "https://www.bilibili.com/" } })

    fireEvent.click(screen.getByRole("button", { name: "保存 Allowlist" }))

    expect(onSaveAllowlist).toHaveBeenCalledWith([
      {
        id: "target_www_bilibili_com_http_80",
        protocol: "http",
        host: "www.bilibili.com",
        port: 80,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
      {
        id: "target_www_bilibili_com_https_443",
        protocol: "https",
        host: "www.bilibili.com",
        port: 443,
        pathPrefix: "/",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      },
    ])
  })

  it("groups existing protocol entries and deletes the target together", () => {
    const onSaveAllowlist = vi.fn()

    render(
      <LocalIntranetPanel
        onSaveAllowlist={onSaveAllowlist}
        allowlist={[
          {
            id: "orders",
            protocol: "https",
            host: "intranet.company.local",
            port: 443,
            pathPrefix: "/",
            methods: ["GET"],
          },
          {
            id: "orders_http",
            protocol: "http",
            host: "intranet.company.local",
            port: 443,
            pathPrefix: "/",
            methods: ["GET"],
          },
        ]}
      />,
    )

    expect(screen.getByDisplayValue("intranet.company.local")).toBeInTheDocument()
    expect(screen.getByDisplayValue("443")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "删除" }))

    expect(onSaveAllowlist).toHaveBeenCalledWith([])
  })

  it("renders connector start command when a lease has a websocket path", () => {
    render(
      <LocalIntranetPanel
        webSocketPath="/v1/sessions/adlg_1/local-intranet/connect?leaseToken=token_1"
        agentDialogBaseUrl="http://127.0.0.1:8787"
      />,
    )

    expect(screen.getByText("启动命令")).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === 'vibe-work local-intranet connect \\\n  --websocket-url "ws://127.0.0.1:8787/v1/sessions/adlg_1/local-intranet/connect?leaseToken=token_1"')).toBeInTheDocument()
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
            steps: ["下载对应系统的安装包", "把 vibe-work 放入 PATH"],
            commands: ["vibe-work --help"],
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
    expect(screen.getByText("vibe-work --help")).toBeInTheDocument()
    expect(screen.getByText("使用指引")).toBeInTheDocument()
    expect(screen.getByText("复制 WebSocket URL")).toBeInTheDocument()
    expect(screen.getByText('vibe-work local-intranet connect --websocket-url "<ws-url>"')).toBeInTheDocument()
  })

  it("renders installer commands from control-plane download base url", () => {
    render(
      <LocalIntranetPanel
        cliDownloads={{
          downloadBaseUrl: "https://cdn.test.local/vibe-work-cli/0.1.3",
          downloads: [
            {
              platform: "darwin-arm64",
              label: "macOS Apple Silicon",
              fileName: "vibe-work-darwin-arm64",
              url: "https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-darwin-arm64",
            },
            {
              platform: "windows-amd64",
              label: "Windows x64",
              fileName: "vibe-work-windows-amd64.exe",
              url: "https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-windows-amd64.exe",
            },
          ],
        }}
      />,
    )

    expect(screen.getByText("CLI 下载")).toBeInTheDocument()
    expect(screen.getByText("macOS / Linux")).toBeInTheDocument()
    expect(screen.getByText("Windows")).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === 'curl -fsSL "https://cdn.test.local/vibe-work-cli/0.1.3/install.sh" -o install-vibe-work.sh\nbash install-vibe-work.sh')).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === 'Invoke-WebRequest -Uri "https://cdn.test.local/vibe-work-cli/0.1.3/install.ps1" -OutFile "$env:TEMP\\install-vibe-work.ps1"\npowershell -ExecutionPolicy Bypass -File "$env:TEMP\\install-vibe-work.ps1"')).toBeInTheDocument()
  })
})

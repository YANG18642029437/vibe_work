import { Button } from "@/components/ui/button"

export interface LocalIntranetAllowlistEntry {
  id: string
  protocol: "http" | "https"
  host: string
  port: number
  pathPrefix: string
  methods: string[]
  description?: string
}

export interface LocalIntranetRequestLogItem {
  requestId: string
  time: string
  method: string
  url: string
  status?: number
  durationMs?: number
  source: "ai" | "web-test"
  errorType?: string
}

export interface LocalIntranetGuideSection {
  title: string
  description: string
  steps: string[]
  commands: string[]
}

export interface LocalIntranetGuide {
  schemaVersion: 1
  source: "skill" | "fallback"
  cliInstall: LocalIntranetGuideSection
  usage: LocalIntranetGuideSection
}

export interface LocalIntranetCliDownloadItem {
  platform: string
  label: string
  fileName: string
  url: string
}

export interface LocalIntranetCliDownloads {
  downloadBaseUrl: string | null
  downloads: LocalIntranetCliDownloadItem[]
}

export interface LocalIntranetPanelProps {
  status?: "disabled" | "waiting" | "connected" | "expired" | "error"
  pairingCode?: string | null
  webSocketPath?: string | null
  agentDialogBaseUrl?: string
  connectorName?: string | null
  leaseExpiresAt?: string | null
  allowlist?: LocalIntranetAllowlistEntry[]
  requests?: LocalIntranetRequestLogItem[]
  guide?: LocalIntranetGuide
  cliDownloads?: LocalIntranetCliDownloads
  loading?: boolean
  error?: string | null
  onCreateLease?: () => void
  onRevokeLease?: () => void
  onAskAiConfigure?: () => void
}

export function LocalIntranetPanel({
  status = "disabled",
  pairingCode,
  webSocketPath,
  agentDialogBaseUrl,
  connectorName,
  leaseExpiresAt,
  allowlist = [],
  requests = [],
  guide,
  cliDownloads,
  loading = false,
  error,
  onCreateLease,
  onRevokeLease,
  onAskAiConfigure,
}: LocalIntranetPanelProps) {
  return (
    <div className="h-full overflow-auto bg-muted/20 p-6">
      <section className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">内网穿透配置</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              通过 vibe-work CLI 访问当前电脑可达的内网 HTTP API。
            </p>
          </div>
          <Button type="button" variant="outline" onClick={onAskAiConfigure}>
            让 AI 帮我配置
          </Button>
        </div>

        {error ? (
          <div className="rounded-md border border-destructive/40 bg-card px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        ) : null}

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">连接状态</div>
          <div className="mt-3 grid gap-2 text-sm text-muted-foreground md:grid-cols-3">
            <span>状态：{loading ? "加载中" : statusLabel(status)}</span>
            <span>Connector：{connectorName || "未连接"}</span>
            <span>Lease：{leaseExpiresAt || "未创建"}</span>
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="button" onClick={onCreateLease}>
              生成 Pairing Code
            </Button>
            <Button type="button" variant="outline" onClick={onRevokeLease}>
              撤销 Lease
            </Button>
          </div>
          {pairingCode ? (
            <div className="mt-4 space-y-3">
              <pre className="rounded-lg border bg-background p-3 text-xs">pairing code: {pairingCode}</pre>
              {webSocketPath && agentDialogBaseUrl ? (
                <div>
                  <div className="text-xs font-medium text-muted-foreground">启动命令</div>
                  <pre className="mt-2 overflow-x-auto rounded-lg border bg-background p-3 text-xs leading-relaxed">
                    {connectorCommand(agentDialogBaseUrl, webSocketPath)}
                  </pre>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {guide ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <GuideSection section={guide.cliInstall} />
            <GuideSection section={guide.usage} />
          </div>
        ) : null}

        {cliDownloads?.downloadBaseUrl ? <CliDownloadSection cliDownloads={cliDownloads} /> : null}

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">Allowlist</div>
          {allowlist.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">尚未配置允许访问的内网 API。</p>
          ) : (
            <div className="mt-3 space-y-2">
              {allowlist.map((entry) => (
                <div key={entry.id} className="rounded-lg border bg-background p-3 text-sm">
                  {entry.methods.join(",")} {entry.protocol}://{entry.host}:{entry.port}
                  {entry.pathPrefix}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">最近请求</div>
          {requests.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">还没有通过本机内网能力发起请求。</p>
          ) : (
            <div className="mt-3 space-y-2">
              {requests.map((item) => (
                <div key={item.requestId} className="rounded-lg border bg-background p-3 text-xs text-muted-foreground">
                  {item.time} {item.method} {item.url} {item.status ?? item.errorType ?? "pending"}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function CliDownloadSection({ cliDownloads }: { cliDownloads: LocalIntranetCliDownloads }) {
  const downloadBaseUrl = cliDownloads.downloadBaseUrl
  if (!downloadBaseUrl) {
    return null
  }

  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="text-sm font-medium">CLI 下载</div>
      <p className="mt-2 text-sm text-muted-foreground">
        下载地址来自 control-plane 当前环境配置。安装脚本会自动选择当前系统架构对应的 vibe-work CLI。
      </p>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border bg-background p-3">
          <div className="text-sm font-medium">macOS / Linux</div>
          <pre className="mt-3 overflow-x-auto rounded-md border bg-card p-3 text-xs leading-relaxed">
            {unixInstallCommand(downloadBaseUrl)}
          </pre>
        </div>
        <div className="rounded-lg border bg-background p-3">
          <div className="text-sm font-medium">Windows</div>
          <pre className="mt-3 overflow-x-auto rounded-md border bg-card p-3 text-xs leading-relaxed">
            {windowsInstallCommand(downloadBaseUrl)}
          </pre>
        </div>
      </div>
    </div>
  )
}

function GuideSection({ section }: { section: LocalIntranetGuideSection }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <div className="text-sm font-medium">{section.title}</div>
      <p className="mt-2 text-sm text-muted-foreground">{section.description}</p>
      <ol className="mt-4 space-y-2 text-sm text-muted-foreground">
        {section.steps.map((step, index) => (
          <li key={step} className="flex gap-2">
            <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border text-center text-[11px] leading-5">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <div className="mt-4 space-y-2">
        {section.commands.map((command) => (
          <pre key={command} className="overflow-x-auto rounded-lg border bg-background p-3 text-xs leading-relaxed">
            {command}
          </pre>
        ))}
      </div>
    </div>
  )
}

function unixInstallCommand(downloadBaseUrl: string) {
  return `curl -fsSL "${downloadBaseUrl}/install.sh" -o install-vibe-work.sh\nbash install-vibe-work.sh`
}

function windowsInstallCommand(downloadBaseUrl: string) {
  return `Invoke-WebRequest -Uri "${downloadBaseUrl}/install.ps1" -OutFile "$env:TEMP\\install-vibe-work.ps1"\npowershell -ExecutionPolicy Bypass -File "$env:TEMP\\install-vibe-work.ps1"`
}

function connectorCommand(agentDialogBaseUrl: string, webSocketPath: string) {
  return `vibe-work local-intranet connect \\\n  --websocket-url "${toWebSocketUrl(agentDialogBaseUrl, webSocketPath)}"`
}

function toWebSocketUrl(agentDialogBaseUrl: string, webSocketPath: string) {
  const baseUrl = new URL(agentDialogBaseUrl)
  baseUrl.protocol = baseUrl.protocol === "https:" ? "wss:" : "ws:"
  const pathUrl = new URL(webSocketPath, baseUrl)
  pathUrl.protocol = baseUrl.protocol
  return pathUrl.toString()
}

function statusLabel(status: NonNullable<LocalIntranetPanelProps["status"]>) {
  return {
    disabled: "未启用",
    waiting: "等待连接",
    connected: "已连接",
    expired: "已过期",
    error: "错误",
  }[status]
}

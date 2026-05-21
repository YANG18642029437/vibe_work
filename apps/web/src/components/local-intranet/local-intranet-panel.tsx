import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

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
  webSocketPath?: string | null
  agentDialogBaseUrl?: string
  connectorName?: string | null
  leaseExpiresAt?: string | null
  allowlist?: LocalIntranetAllowlistEntry[]
  requests?: LocalIntranetRequestLogItem[]
  guide?: LocalIntranetGuide
  cliDownloads?: LocalIntranetCliDownloads
  loading?: boolean
  savingAllowlist?: boolean
  error?: string | null
  onCreateLease?: () => void
  onRevokeLease?: () => void
  onSaveAllowlist?: (allowlist: LocalIntranetAllowlistEntry[]) => void | Promise<void>
  onAskAiConfigure?: () => void
}

interface AllowlistDraft {
  id: string
  protocol: "http" | "https"
  host: string
  port: string
  pathPrefix: string
  methods: string
  description: string
}

const EMPTY_ALLOWLIST: LocalIntranetAllowlistEntry[] = []
const EMPTY_REQUESTS: LocalIntranetRequestLogItem[] = []

export function LocalIntranetPanel({
  status = "disabled",
  webSocketPath,
  agentDialogBaseUrl,
  connectorName,
  leaseExpiresAt,
  allowlist = EMPTY_ALLOWLIST,
  requests = EMPTY_REQUESTS,
  guide,
  cliDownloads,
  loading = false,
  savingAllowlist = false,
  error,
  onCreateLease,
  onRevokeLease,
  onSaveAllowlist,
  onAskAiConfigure,
}: LocalIntranetPanelProps) {
  const [drafts, setDrafts] = useState<AllowlistDraft[]>(() => allowlist.map(toDraft))

  useEffect(() => {
    setDrafts(allowlist.map(toDraft))
  }, [allowlist])

  const canSaveAllowlist = Boolean(onSaveAllowlist) && drafts.every(isDraftValid)

  function handleAddAllowlistEntry() {
    setDrafts((current) => [...current, newAllowlistDraft()])
  }

  function handleChangeAllowlistEntry(id: string, patch: Partial<AllowlistDraft>) {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...patch } : draft))
  }

  function handleDeleteAllowlistEntry(id: string) {
    const next = drafts.filter((draft) => draft.id !== id)
    setDrafts(next)
    if (onSaveAllowlist) {
      void onSaveAllowlist(next.map(toEntry))
    }
  }

  function handleSaveAllowlist() {
    if (!canSaveAllowlist || !onSaveAllowlist) {
      return
    }
    void onSaveAllowlist(drafts.map(toEntry))
  }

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
              生成连接命令
            </Button>
            <Button type="button" variant="outline" onClick={onRevokeLease}>
              撤销 Lease
            </Button>
          </div>
          {webSocketPath && agentDialogBaseUrl ? (
            <div className="mt-4 space-y-3">
              <div>
                <div className="text-xs font-medium text-muted-foreground">启动命令</div>
                <pre className="mt-2 overflow-x-auto rounded-lg border bg-background p-3 text-xs leading-relaxed">
                  {connectorCommand(agentDialogBaseUrl, webSocketPath)}
                </pre>
              </div>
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
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Allowlist</div>
              <p className="mt-1 text-xs text-muted-foreground">
                只允许 AI 访问这里明确授权的 HTTP/HTTPS 地址。
              </p>
            </div>
            <Button type="button" variant="outline" onClick={handleAddAllowlistEntry}>
              添加规则
            </Button>
          </div>
          {drafts.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">尚未配置允许访问的内网 API。</p>
          ) : (
            <div className="mt-4 space-y-3">
              {drafts.map((entry, index) => (
                <div key={entry.id} className="rounded-lg border bg-background p-3">
                  <div className="grid gap-3 md:grid-cols-[110px_1fr_120px]">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-protocol`}>
                      协议
                      <select
                        id={`${entry.id}-protocol`}
                        aria-label={`协议 ${index + 1}`}
                        className="mt-1 h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                        value={entry.protocol}
                        onChange={(event) =>
                          handleChangeAllowlistEntry(entry.id, { protocol: event.target.value as "http" | "https" })
                        }
                      >
                        <option value="https">https</option>
                        <option value="http">http</option>
                      </select>
                    </label>
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-host`}>
                      Host
                      <Input
                        id={`${entry.id}-host`}
                        aria-label={`Host ${index + 1}`}
                        className="mt-1"
                        placeholder="dev-api.internal"
                        value={entry.host}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { host: event.target.value })}
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-port`}>
                      端口
                      <Input
                        id={`${entry.id}-port`}
                        aria-label={`端口 ${index + 1}`}
                        className="mt-1"
                        inputMode="numeric"
                        placeholder="443"
                        value={entry.port}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { port: event.target.value })}
                      />
                    </label>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-[1fr_180px]">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-path`}>
                      路径前缀
                      <Input
                        id={`${entry.id}-path`}
                        aria-label={`路径前缀 ${index + 1}`}
                        className="mt-1"
                        placeholder="/api"
                        value={entry.pathPrefix}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { pathPrefix: event.target.value })}
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-methods`}>
                      Methods
                      <Input
                        id={`${entry.id}-methods`}
                        aria-label={`Methods ${index + 1}`}
                        className="mt-1"
                        placeholder="GET,POST"
                        value={entry.methods}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { methods: event.target.value })}
                      />
                    </label>
                  </div>
                  <label className="mt-3 block text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-description`}>
                    说明
                    <Textarea
                      id={`${entry.id}-description`}
                      aria-label={`说明 ${index + 1}`}
                      className="mt-1 min-h-12"
                      placeholder="这个地址用于..."
                      value={entry.description}
                      onChange={(event) => handleChangeAllowlistEntry(entry.id, { description: event.target.value })}
                    />
                  </label>
                  <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>
                      {isDraftValid(entry) ? previewAllowlistDraft(entry) : "请填写 Host、端口和以 / 开头的路径前缀"}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingAllowlist}
                      onClick={() => handleDeleteAllowlistEntry(entry.id)}
                    >
                      删除
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={!canSaveAllowlist || savingAllowlist}
                  onClick={handleSaveAllowlist}
                >
                  {savingAllowlist ? "保存中" : "保存 Allowlist"}
                </Button>
              </div>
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

function toDraft(entry: LocalIntranetAllowlistEntry): AllowlistDraft {
  return {
    id: entry.id,
    protocol: entry.protocol,
    host: entry.host,
    port: String(entry.port),
    pathPrefix: entry.pathPrefix,
    methods: entry.methods.join(","),
    description: entry.description ?? "",
  }
}

function newAllowlistDraft(): AllowlistDraft {
  return {
    id: `allow_${Date.now().toString(36)}`,
    protocol: "https",
    host: "",
    port: "443",
    pathPrefix: "/",
    methods: "GET",
    description: "",
  }
}

function toEntry(draft: AllowlistDraft): LocalIntranetAllowlistEntry {
  return {
    id: draft.id,
    protocol: draft.protocol,
    host: draft.host.trim(),
    port: Number.parseInt(draft.port, 10),
    pathPrefix: normalizePathPrefix(draft.pathPrefix),
    methods: normalizeMethods(draft.methods),
    description: draft.description.trim() || undefined,
  }
}

function isDraftValid(draft: AllowlistDraft) {
  const port = Number.parseInt(draft.port, 10)
  return draft.host.trim().length > 0
    && Number.isInteger(port)
    && port > 0
    && port <= 65535
    && normalizePathPrefix(draft.pathPrefix).startsWith("/")
}

function normalizePathPrefix(pathPrefix: string) {
  const trimmed = pathPrefix.trim()
  if (!trimmed) {
    return "/"
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`
}

function normalizeMethods(methods: string) {
  const normalized = methods
    .split(/[\s,]+/)
    .map((method) => method.trim().toUpperCase())
    .filter(Boolean)
  return normalized.length > 0 ? Array.from(new Set(normalized)) : ["GET"]
}

function previewAllowlistDraft(draft: AllowlistDraft) {
  const entry = toEntry(draft)
  return `${entry.methods.join(",")} ${entry.protocol}://${entry.host}:${entry.port}${entry.pathPrefix}`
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

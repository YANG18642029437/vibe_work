import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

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

interface AllowlistTargetDraft {
  id: string
  host: string
  port: string
}

const ALLOWLIST_PROTOCOLS: Array<LocalIntranetAllowlistEntry["protocol"]> = ["http", "https"]
const ALLOWLIST_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]
const DEFAULT_PORTS: Record<LocalIntranetAllowlistEntry["protocol"], number> = { http: 80, https: 443 }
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
  const [drafts, setDrafts] = useState<AllowlistTargetDraft[]>(() => toTargetDrafts(allowlist))

  useEffect(() => {
    setDrafts(toTargetDrafts(allowlist))
  }, [allowlist])

  const canSaveAllowlist = Boolean(onSaveAllowlist) && drafts.every(isDraftValid)

  function handleAddAllowlistEntry() {
    setDrafts((current) => [...current, newAllowlistDraft()])
  }

  function handleChangeAllowlistEntry(id: string, patch: Partial<AllowlistTargetDraft>) {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...patch } : draft))
  }

  function handleDeleteAllowlistEntry(id: string) {
    const next = drafts.filter((draft) => draft.id !== id)
    setDrafts(next)
    if (onSaveAllowlist) {
      void onSaveAllowlist(next.flatMap(toEntries))
    }
  }

  function handleSaveAllowlist() {
    if (!canSaveAllowlist || !onSaveAllowlist) {
      return
    }
    void onSaveAllowlist(drafts.flatMap(toEntries))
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
                只允许 AI 访问这里明确授权的域名或 IP 和端口。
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
                  <div className="grid gap-3 md:grid-cols-[1fr_120px]">
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-host`}>
                      域名或 IP
                      <Input
                        id={`${entry.id}-host`}
                        aria-label={`域名或 IP ${index + 1}`}
                        className="mt-1"
                        placeholder="dev-api.internal 或 192.168.1.10"
                        value={entry.host}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { host: event.target.value })}
                      />
                    </label>
                    <label className="text-xs font-medium text-muted-foreground" htmlFor={`${entry.id}-port`}>
                      端口（可选）
                      <Input
                        id={`${entry.id}-port`}
                        aria-label={`端口（可选） ${index + 1}`}
                        className="mt-1"
                        inputMode="numeric"
                        placeholder="默认 80/443"
                        value={entry.port}
                        onChange={(event) => handleChangeAllowlistEntry(entry.id, { port: event.target.value })}
                      />
                    </label>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>
                      {isDraftValid(entry) ? previewAllowlistDraft(entry) : "请填写域名或 IP；端口为空时默认使用 HTTP 80 / HTTPS 443"}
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

function toTargetDrafts(allowlist: LocalIntranetAllowlistEntry[]): AllowlistTargetDraft[] {
  const grouped = new Map<string, AllowlistTargetDraft>()
  const consumedDefaultKeys = new Set<string>()
  const byHost = new Map<string, LocalIntranetAllowlistEntry[]>()

  for (const entry of allowlist) {
    const host = normalizeTargetInput(entry.host).host
    const port = entry.port
    if (!host || !Number.isInteger(port)) {
      continue
    }
    const hostKey = host.toLowerCase()
    byHost.set(hostKey, [...(byHost.get(hostKey) ?? []), entry])
  }

  for (const [hostKey, entries] of byHost.entries()) {
    const httpDefault = entries.find((entry) => entry.protocol === "http" && entry.port === DEFAULT_PORTS.http)
    const httpsDefault = entries.find((entry) => entry.protocol === "https" && entry.port === DEFAULT_PORTS.https)
    if (httpDefault && httpsDefault) {
      const host = httpDefault.host.trim()
      grouped.set(`${hostKey}:default`, {
        id: targetId(host),
        host,
        port: "",
      })
      consumedDefaultKeys.add(`${hostKey}:http:${DEFAULT_PORTS.http}`)
      consumedDefaultKeys.add(`${hostKey}:https:${DEFAULT_PORTS.https}`)
    }
  }

  for (const entry of allowlist) {
    const host = normalizeTargetInput(entry.host).host
    const port = entry.port
    if (!host || !Number.isInteger(port)) {
      continue
    }
    if (consumedDefaultKeys.has(`${host.toLowerCase()}:${entry.protocol}:${port}`)) {
      continue
    }
    const key = `${host.toLowerCase()}:${port}`
    if (!grouped.has(key)) {
      grouped.set(key, {
        id: targetId(host, port),
        host,
        port: String(port),
      })
    }
  }
  return Array.from(grouped.values())
}

function newAllowlistDraft(): AllowlistTargetDraft {
  return {
    id: `allow_${Date.now().toString(36)}`,
    host: "",
    port: "",
  }
}

function toEntries(draft: AllowlistTargetDraft): LocalIntranetAllowlistEntry[] {
  const target = normalizeTargetInput(draft.host)
  const explicitPort = draft.port.trim() ? Number.parseInt(draft.port, 10) : target.port
  return ALLOWLIST_PROTOCOLS.map((protocol) => ({
    id: entryId(target.host, explicitPort, protocol),
    protocol,
    host: target.host,
    port: explicitPort ?? DEFAULT_PORTS[protocol],
    pathPrefix: "/",
    methods: ALLOWLIST_METHODS,
  }))
}

function isDraftValid(draft: AllowlistTargetDraft) {
  if (!normalizeTargetInput(draft.host).host) {
    return false
  }
  if (!draft.port.trim()) {
    return true
  }
  const port = Number.parseInt(draft.port, 10)
  return Number.isInteger(port)
    && port > 0
    && port <= 65535
}

function previewAllowlistDraft(draft: AllowlistTargetDraft) {
  const target = normalizeTargetInput(draft.host)
  const host = target.host || draft.host.trim()
  const port = draft.port.trim() || (target.port === null ? "" : String(target.port))
  if (!draft.port.trim()) {
    return target.port === null ? `${host}（默认 HTTP 80 / HTTPS 443）` : `${host}:${port}`
  }
  return `${host}:${Number.parseInt(draft.port, 10)}`
}

function entryId(host: string, port: number | null, protocol: LocalIntranetAllowlistEntry["protocol"]) {
  if (port === null) {
    return `${targetId(host)}_${protocol}_${DEFAULT_PORTS[protocol]}`
  }
  return `${targetId(host, port)}_${protocol}`
}

function targetId(host: string, port?: number) {
  const safeHost = host.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")
  return port === undefined ? `target_${safeHost}` : `target_${safeHost}_${port}`
}

function normalizeTargetInput(input: string): { host: string; port: number | null } {
  const value = input.trim()
  if (!value) {
    return { host: "", port: null }
  }
  const parsed = parseTargetUrl(value)
  if (parsed) {
    return parsed
  }
  return { host: value.toLowerCase(), port: null }
}

function parseTargetUrl(value: string): { host: string; port: number | null } | null {
  const candidates = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? [value] : [`http://${value}`]
  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate)
      const host = parsed.hostname.toLowerCase()
      if (!host) {
        continue
      }
      return { host, port: parsed.port ? Number.parseInt(parsed.port, 10) : null }
    } catch {
      // Try the next parsing strategy.
    }
  }
  return null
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

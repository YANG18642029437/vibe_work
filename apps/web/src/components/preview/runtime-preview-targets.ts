import type { RunProfileIndex, RunProfileRuntimeState, RunProfileStatus } from "@/lib/api/agent-dialog-client"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"

export interface RuntimePreviewTarget {
  id: string
  label: string
  url: string
  status: RunProfileStatus | ProjectPreviewView["status"]
  port?: number | null
  source?: string | null
  message?: string | null
  primary?: boolean
}

export interface RuntimePreviewTargetResult {
  targets: RuntimePreviewTarget[]
  defaultTargetId?: string
}

export function buildRuntimePreviewTargets(input: {
  preview?: ProjectPreviewView
  index?: RunProfileIndex
  runtimeState?: RunProfileRuntimeState
  agentDialogBaseUrl?: string
  previewHost?: string | null
  previewProtocol?: string
}): RuntimePreviewTargetResult {
  const hasRunProfileConfig = Boolean(input.index?.profiles.length)
  const controlPlaneTarget = hasRunProfileConfig ? null : toControlPlaneTarget(input.preview)
  const profileTargets = toRunProfileTargets(
    input.index,
    input.runtimeState,
    input.agentDialogBaseUrl,
    input.previewHost,
    input.previewProtocol,
  )
  const primaryProfile = profileTargets.find((target) => target.primary)
  const defaultTargetId = primaryProfile?.id ?? profileTargets[0]?.id ?? controlPlaneTarget?.id
  const targets = sortPreviewTargets(
    [...(controlPlaneTarget ? [controlPlaneTarget] : []), ...profileTargets],
    defaultTargetId,
  )

  return { targets, defaultTargetId }
}

function toControlPlaneTarget(preview?: ProjectPreviewView): RuntimePreviewTarget | null {
  if (!preview?.url || preview.status !== "ready") {
    return null
  }
  return {
    id: "control-plane-preview",
    label: "默认预览",
    url: preview.url,
    status: preview.status,
    port: preview.port,
    source: preview.source,
    message: preview.message,
  }
}

function toRunProfileTargets(
  index?: RunProfileIndex,
  runtimeState?: RunProfileRuntimeState,
  agentDialogBaseUrl?: string,
  previewHost?: string | null,
  previewProtocol?: string,
): RuntimePreviewTarget[] {
  if (!index?.profiles.length) {
    return []
  }
  return index.profiles.flatMap((profile) => {
    const state = runtimeState?.profiles[profile.profileId]
    if (!state?.url || state.status !== "running") {
      return []
    }
    const previewPort = profile.ports.find((port) => port.preview) ?? profile.ports[0]
    const url = rewriteSandboxPreviewUrl(
      state.url,
      previewPort?.containerPort,
      agentDialogBaseUrl,
      previewHost,
      previewProtocol,
    )
    return [
      {
        id: `run-profile:${profile.profileId}`,
        label: profile.name,
        url,
        status: state.status,
        port: previewPort?.containerPort,
        source: profile.profileId,
        message: state.error,
        primary: profile.primaryPreview === true,
      },
    ]
  })
}

function rewriteSandboxPreviewUrl(
  rawUrl: string,
  port?: number | null,
  agentDialogBaseUrl?: string,
  previewHost?: string | null,
  previewProtocol = "http:",
): string {
  if (!agentDialogBaseUrl || !port) {
    return rawUrl
  }

  const proxyParts = parseOpenSandboxProxyBase(agentDialogBaseUrl)
  if (!proxyParts) {
    return rawUrl
  }

  const suffix = parseUrlSuffix(rawUrl)
  const hostBase = rewriteOpenSandboxPreviewHost(proxyParts.sandboxId, port, previewHost, previewProtocol)
  if (hostBase) {
    return `${hostBase}${suffix}`
  }

  const proxyBase = rewriteOpenSandboxProxyPort(proxyParts, port)
  return `${proxyBase}${suffix}`
}

export function resolveRunProfileExternalUrl(input: {
  internalUrl?: string | null
  port?: number | null
  agentDialogBaseUrl?: string
  previewHost?: string | null
  previewProtocol?: string
}): string | null {
  if (!input.internalUrl) {
    return null
  }

  const externalUrl = rewriteSandboxPreviewUrl(
    input.internalUrl,
    input.port,
    input.agentDialogBaseUrl,
    input.previewHost,
    input.previewProtocol,
  )
  return externalUrl === input.internalUrl ? null : externalUrl
}

function parseOpenSandboxProxyBase(agentDialogBaseUrl: string): {
  absolute: boolean
  parsed: URL
  sandboxId: string
  proxyIndex: number
} | null {
  const absolute = isAbsoluteUrl(agentDialogBaseUrl)
  const parsed = new URL(agentDialogBaseUrl, "http://vibe-work.local")
  const segments = parsed.pathname.split("/")
  const sandboxIndex = segments.findIndex((segment) => segment === "sandboxes")
  const proxyIndex = segments.findIndex((segment) => segment === "proxy")
  if (sandboxIndex < 0 || sandboxIndex + 1 >= segments.length || proxyIndex < 0 || proxyIndex + 1 >= segments.length) {
    return null
  }

  return { absolute, parsed, sandboxId: segments[sandboxIndex + 1], proxyIndex }
}

function rewriteOpenSandboxProxyPort(
  proxyParts: { absolute: boolean; parsed: URL; proxyIndex: number },
  port: number,
): string {
  const parsed = new URL(proxyParts.parsed.toString())
  const segments = parsed.pathname.split("/")

  segments[proxyParts.proxyIndex + 1] = String(port)
  parsed.pathname = segments.join("/")
  parsed.search = ""
  parsed.hash = ""

  if (proxyParts.absolute) {
    return trimTrailingSlash(parsed.toString())
  }
  return trimTrailingSlash(`${parsed.pathname}${parsed.search}${parsed.hash}`)
}

function rewriteOpenSandboxPreviewHost(
  sandboxId: string,
  port: number,
  previewHost?: string | null,
  previewProtocol = "http:",
): string | null {
  if (!previewHost) {
    return null
  }

  const parsed = new URL(`${previewProtocol}//${previewHost}`)
  const baseHost = toLocalPreviewBaseHost(parsed.hostname)
  if (!baseHost) {
    return null
  }

  const hostPort = parsed.port ? `:${parsed.port}` : ""
  return trimTrailingSlash(`${parsed.protocol}//vw-${sandboxId}-p${port}.${baseHost}${hostPort}`)
}

function toLocalPreviewBaseHost(hostname: string): string | null {
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1" || hostname === "::1") {
    return "localhost"
  }
  return null
}

function parseUrlSuffix(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    return ensureLeadingSlash(`${parsed.pathname}${parsed.search}${parsed.hash}`)
  } catch {
    return "/"
  }
}

function isAbsoluteUrl(value: string): boolean {
  return /^[a-z][a-z\d+.-]*:\/\//i.test(value)
}

function trimTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value
}

function ensureLeadingSlash(value: string): string {
  return value.startsWith("/") ? value : `/${value}`
}

function sortPreviewTargets(targets: RuntimePreviewTarget[], defaultTargetId?: string): RuntimePreviewTarget[] {
  return [...targets].sort((left, right) => {
    if (left.id === defaultTargetId) {
      return -1
    }
    if (right.id === defaultTargetId) {
      return 1
    }
    return 0
  })
}

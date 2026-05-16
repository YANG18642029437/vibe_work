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
}): RuntimePreviewTargetResult {
  const controlPlaneTarget = toControlPlaneTarget(input.preview)
  const profileTargets = toRunProfileTargets(input.index, input.runtimeState)
  const primaryProfile = profileTargets.find((target) => target.primary)
  const defaultTargetId = primaryProfile?.id ?? controlPlaneTarget?.id ?? profileTargets[0]?.id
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

function toRunProfileTargets(index?: RunProfileIndex, runtimeState?: RunProfileRuntimeState): RuntimePreviewTarget[] {
  if (!index?.profiles.length) {
    return []
  }
  return index.profiles.flatMap((profile) => {
    const state = runtimeState?.profiles[profile.profileId]
    if (!state?.url || state.status !== "running") {
      return []
    }
    const previewPort = profile.ports.find((port) => port.preview) ?? profile.ports[0]
    return [
      {
        id: `run-profile:${profile.profileId}`,
        label: profile.name,
        url: state.url,
        status: state.status,
        port: previewPort?.containerPort,
        source: profile.profileId,
        message: state.error,
        primary: profile.primaryPreview === true,
      },
    ]
  })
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

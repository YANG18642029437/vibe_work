import type { RunProfile, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

const ACTIVE_PROFILE_STATUSES = new Set(["running", "starting"])

export function profilesToStartOnWorkspaceOpen(
  profiles: RunProfile[],
  runtimeState?: RunProfileRuntimeState,
): RunProfile[] {
  return profiles.filter((profile) => {
    if (!profile.autoRestart || profile.runMode !== "long_running") {
      return false
    }
    const status = runtimeState?.profiles[profile.profileId]?.status
    return !status || !ACTIVE_PROFILE_STATUSES.has(status)
  })
}

export function matchProfilesForChangedPaths(profiles: RunProfile[], changedPaths: string[]): RunProfile[] {
  const normalizedPaths = changedPaths.map(normalizeWorkspacePath).filter(Boolean)
  if (normalizedPaths.length === 0) {
    return []
  }
  return profiles.filter((profile) => {
    if (!profile.watchChanges) {
      return false
    }
    const scopes = profile.watchScopes?.length ? profile.watchScopes : [profile.cwd]
    return normalizedPaths.some((path) =>
      scopes.some((scope) => pathMatchesScope(path, normalizeWorkspacePath(scope))),
    )
  })
}

function pathMatchesScope(path: string, scope: string) {
  return Boolean(scope) && (path === scope || path.startsWith(`${scope}/`))
}

function normalizeWorkspacePath(path: string) {
  return path.replace(/\\/g, "/").replace(/^\.?\//, "").replace(/\/+$/, "")
}

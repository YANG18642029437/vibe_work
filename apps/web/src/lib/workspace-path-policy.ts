const WEB_PROTECTED_WORKSPACE_ROOTS = new Set([".agent-state", ".skills"])

export function isWorkspaceWebMutationProtectedPath(path?: string | null): boolean {
  if (!path) {
    return false
  }
  const firstSegment = path.replaceAll("\\", "/").replace(/^\/+/, "").split("/").filter(Boolean)[0]
  return firstSegment ? WEB_PROTECTED_WORKSPACE_ROOTS.has(firstSegment) : false
}

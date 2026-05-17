export function formatTerminalCwd(cwd?: string) {
  if (!cwd) {
    return "等待 sandbox session"
  }

  const workspaceMatch = cwd.match(/^\/workspace\/projects\/[^/]+(?<rest>\/.*)?$/)
  if (workspaceMatch) {
    return `~/project${workspaceMatch.groups?.rest ?? ""}`
  }

  const segments = cwd.split("/").filter(Boolean)
  if (segments.length <= 2) {
    return cwd
  }
  return `.../${segments.slice(-2).join("/")}`
}

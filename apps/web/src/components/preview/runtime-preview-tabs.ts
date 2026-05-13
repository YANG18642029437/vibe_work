export const RUNTIME_PREVIEW_TAB = "runtime-preview"
export const WORKSPACE_TOOL_HUB_TAB = "workspace-tool-hub"
export const VERSION_CONTROL_TAB = "version-control"
export const TERMINAL_TAB = "terminal"

export function fileTabId(path: string) {
  return `file:${path}`
}

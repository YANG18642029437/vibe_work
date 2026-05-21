export const RUNTIME_PREVIEW_TAB = "runtime-preview"
export const WORKSPACE_TOOL_HUB_TAB = "workspace-tool-hub"
export const EDITOR_TAB = "editor"
export const AGENT_DIALOG_SETTINGS_TAB = "agent-dialog-settings"
export const WORKSPACE_PREVIEW_SETTINGS_TAB = "workspace-preview-settings"
export const VERSION_CONTROL_TAB = "version-control"
export const TERMINAL_TAB = "terminal"
export const LOCAL_INTRANET_TAB = "local-intranet"

export function fileTabId(path: string) {
  return `file:${path}`
}

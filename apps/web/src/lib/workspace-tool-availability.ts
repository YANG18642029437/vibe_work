import type { AgentSkillSummary } from "@/lib/api/agent-dialog-client"

export type WorkspaceToolId =
  | "preview"
  | "editor"
  | "terminal"
  | "version-control"
  | "local-intranet"
  | "integration-management"
  | "agent-dialog-settings"

export type WorkspaceToolAvailability = Record<WorkspaceToolId, boolean>

export const WORKSPACE_TOOL_SKILL_REQUIREMENTS: Partial<Record<WorkspaceToolId, string>> = {
  preview: "vibe-work-workspace-preview",
  "version-control": "vibe-work-git-governance",
  "local-intranet": "vibe-work-local-intranet",
}

export const DEFAULT_WORKSPACE_TOOL_AVAILABILITY: WorkspaceToolAvailability = {
  preview: false,
  editor: true,
  terminal: true,
  "version-control": false,
  "local-intranet": false,
  "integration-management": true,
  "agent-dialog-settings": true,
}

export function buildWorkspaceToolAvailability(skills: Pick<AgentSkillSummary, "skillCode" | "installed">[]) {
  const installedSkillCodes = new Set(
    skills.filter((skill) => skill.installed).map((skill) => skill.skillCode),
  )
  return Object.fromEntries(
    (Object.keys(DEFAULT_WORKSPACE_TOOL_AVAILABILITY) as WorkspaceToolId[]).map((toolId) => {
      const requiredSkillCode = WORKSPACE_TOOL_SKILL_REQUIREMENTS[toolId]
      return [
        toolId,
        requiredSkillCode ? installedSkillCodes.has(requiredSkillCode) : DEFAULT_WORKSPACE_TOOL_AVAILABILITY[toolId],
      ]
    }),
  ) as WorkspaceToolAvailability
}

export function isWorkspaceToolAvailable(availability: Partial<WorkspaceToolAvailability>, toolId: WorkspaceToolId) {
  return availability[toolId] ?? DEFAULT_WORKSPACE_TOOL_AVAILABILITY[toolId]
}

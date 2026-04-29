export const DEFAULT_CODING_TOOLS = ["read", "grep", "find", "ls", "bash", "write"] as const;

export class ToolRegistry {
  listPlanningTools(): string[] {
    return [...DEFAULT_CODING_TOOLS];
  }
}

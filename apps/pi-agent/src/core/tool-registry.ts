export interface PlanningToolDefinition {
  name: string;
  description: string;
  invocationHint: string;
  execution: "control-plane-task-api";
}

export const DEFAULT_CODING_TOOLS: PlanningToolDefinition[] = [
  {
    name: "read",
    description: "Read file content from task workspace in sandbox",
    invocationHint: "GET /tasks/{taskId}/files/read?path=<relative_path>",
    execution: "control-plane-task-api"
  },
  {
    name: "write",
    description: "Write file content into task workspace in sandbox",
    invocationHint: "POST /tasks/{taskId}/files/write { path, content }",
    execution: "control-plane-task-api"
  },
  {
    name: "bash",
    description: "Execute one shell command in task sandbox workspace",
    invocationHint: "POST /tasks/{taskId}/run-command { command }",
    execution: "control-plane-task-api"
  },
  {
    name: "logs",
    description: "Read runtime execution logs for task sandbox",
    invocationHint: "GET /tasks/{taskId}/logs?limit=<n>",
    execution: "control-plane-task-api"
  },
  {
    name: "grep",
    description: "Find content by running grep in task sandbox",
    invocationHint: "Use bash tool to execute grep command in workspace",
    execution: "control-plane-task-api"
  },
  {
    name: "find",
    description: "Find files by running find in task sandbox",
    invocationHint: "Use bash tool to execute find command in workspace",
    execution: "control-plane-task-api"
  },
  {
    name: "ls",
    description: "List files by running ls in task sandbox",
    invocationHint: "Use bash tool to execute ls command in workspace",
    execution: "control-plane-task-api"
  }
] as const;

export class ToolRegistry {
  listPlanningTools(): string[] {
    return DEFAULT_CODING_TOOLS.map((tool) => tool.name);
  }

  listPlanningToolDefinitions(): PlanningToolDefinition[] {
    return DEFAULT_CODING_TOOLS.map((tool) => ({ ...tool }));
  }
}

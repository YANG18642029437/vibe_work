export type PlanningMode = "pi-llm" | "pi-rule-based" | "pi-mock";

export interface PlanningBuildRequest {
  projectId?: string;
  taskId?: string;
  prompt: string;
  context?: Record<string, unknown>;
}

export interface PlanningBuildResponse {
  mode: PlanningMode;
  prompt: string;
  strategy: string;
  steps: string[];
  command: string;
  provider?: string;
  model?: string;
  latencyMs: number;
}

export class PiAgentError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
  }
}

const hasText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

const normalizeText = (value: unknown): string | undefined => (hasText(value) ? value.trim() : undefined);

export const parsePlanningBuildRequest = (input: unknown): PlanningBuildRequest => {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new PiAgentError("INVALID_REQUEST", "request body must be an object", 400);
  }
  const payload = input as Record<string, unknown>;
  const prompt = normalizeText(payload.prompt);
  if (!prompt) {
    throw new PiAgentError("INVALID_REQUEST", "prompt is required", 400);
  }

  return {
    projectId: normalizeText(payload.projectId),
    taskId: normalizeText(payload.taskId),
    prompt,
    context: payload.context && typeof payload.context === "object" && !Array.isArray(payload.context)
      ? (payload.context as Record<string, unknown>)
      : undefined
  };
};

export const ensurePlanningResponse = (
  candidate: Omit<PlanningBuildResponse, "prompt" | "latencyMs">,
  prompt: string,
  latencyMs: number
): PlanningBuildResponse => {
  if (!candidate.strategy || !/^[a-z0-9_]+$/.test(candidate.strategy)) {
    throw new PiAgentError("PI_PLANNING_FAILED", "planning strategy must be snake_case", 502);
  }
  if (!candidate.command || candidate.command.trim().length === 0) {
    throw new PiAgentError("PI_PLANNING_FAILED", "planning command is required", 502);
  }
  if (!candidate.steps || candidate.steps.length === 0) {
    throw new PiAgentError("PI_PLANNING_FAILED", "planning steps are required", 502);
  }

  return {
    ...candidate,
    prompt,
    command: candidate.command.trim(),
    steps: candidate.steps.map((step) => step.trim()).filter(Boolean),
    latencyMs
  };
};

import type { PiAgentConfig } from "../config.js";
import { createPlanningProvider } from "../providers/provider-registry.js";
import { PiAgentError, ensurePlanningResponse, type PlanningBuildRequest, type PlanningBuildResponse } from "./planning-schema.js";
import { buildMockPlanning, buildRuleBasedPlanning } from "./rule-based-planner.js";

export class PlanningService {
  constructor(private readonly config: PiAgentConfig) {}

  async buildPlanning(request: PlanningBuildRequest): Promise<PlanningBuildResponse> {
    const startedAt = Date.now();
    const planningInput = buildPlanningInput(request);
    if (this.config.mode === "mock") {
      return buildMockPlanning(request.prompt, Date.now() - startedAt);
    }

    if (this.config.mode === "llm") {
      const provider = createPlanningProvider(this.config);
      if (provider?.isEnabled()) {
        try {
          const planning = await provider.buildPlanning(planningInput);
          return ensurePlanningResponse(planning, request.prompt, Date.now() - startedAt);
        } catch (error) {
          if (error instanceof PiAgentError && error.code === "PI_PROVIDER_DISABLED") {
            return buildRuleBasedFallback(request, planningInput, Date.now() - startedAt);
          }
          return buildRuleBasedFallback(request, planningInput, Date.now() - startedAt);
        }
      }
    }

    return buildRuleBasedFallback(request, planningInput, Date.now() - startedAt);
  }
}

const buildRuleBasedFallback = (
  request: PlanningBuildRequest,
  planningInput: string,
  latencyMs: number
): PlanningBuildResponse => ({
  ...buildRuleBasedPlanning(planningInput, latencyMs),
  prompt: request.prompt
});

const buildPlanningInput = (request: PlanningBuildRequest): string => {
  const lines = [`用户需求: ${request.prompt}`];
  if (request.projectId) {
    lines.push(`项目ID: ${request.projectId}`);
  }
  if (request.taskId) {
    lines.push(`任务ID: ${request.taskId}`);
  }
  const context = summarizeContext(request.context);
  if (context) {
    lines.push(`任务上下文: ${context}`);
  }
  return lines.join("\n");
};

const summarizeContext = (context: Record<string, unknown> | undefined): string => {
  if (!context) {
    return "";
  }
  const entries = Object.entries(context)
    .map(([key, value]) => `${key}=${summarizeValue(value)}`)
    .filter((entry) => !entry.endsWith("="));
  return entries.join("; ");
};

const summarizeValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return trimForPlanning(value);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return trimForPlanning(JSON.stringify(value.slice(0, 5)));
  }
  if (typeof value === "object") {
    return trimForPlanning(JSON.stringify(value));
  }
  return "";
};

const trimForPlanning = (value: string): string => {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 500 ? `${normalized.slice(0, 500)}...` : normalized;
};

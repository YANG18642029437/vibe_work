import type { PiAgentConfig } from "../config.js";
import { CodingAgentHost } from "../core/coding-agent-host.js";
import { createPlanningProvider } from "../providers/provider-registry.js";
import { PiAgentError, ensurePlanningResponse, normalizeSessionKey, type PlanningBuildRequest, type PlanningBuildResponse } from "./planning-schema.js";
import { buildMockPlanning, buildRuleBasedPlanning } from "./rule-based-planner.js";

export class PlanningService {
  private readonly codingAgentHost: CodingAgentHost;

  constructor(private readonly config: PiAgentConfig) {
    this.codingAgentHost = new CodingAgentHost(config);
  }

  async buildPlanning(request: PlanningBuildRequest): Promise<PlanningBuildResponse> {
    const startedAt = Date.now();
    const sessionKey = resolveSessionKey(request);
    const runtimeContext = await this.codingAgentHost.beginPlanning(request, sessionKey);
    const planningInput = runtimeContext.planningInput;
    let planning: PlanningBuildResponse;
    if (this.config.mode === "mock") {
      planning = { ...buildMockPlanning(request.prompt, Date.now() - startedAt), sessionKey };
      planning.runtime = await this.codingAgentHost.completePlanning(runtimeContext, planning);
      return planning;
    }

    if (this.config.mode === "llm") {
      const provider = createPlanningProvider(this.config);
      if (provider?.isEnabled()) {
        try {
          const providerPlanning = await provider.buildPlanning(planningInput);
          planning = ensurePlanningResponse(providerPlanning, sessionKey, request.prompt, Date.now() - startedAt);
          planning.runtime = await this.codingAgentHost.completePlanning(runtimeContext, planning);
          return planning;
        } catch (error) {
          if (error instanceof PiAgentError && error.code === "PI_PROVIDER_DISABLED") {
            planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
            planning.runtime = await this.codingAgentHost.completePlanning(runtimeContext, planning);
            return planning;
          }
          planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
          planning.runtime = await this.codingAgentHost.completePlanning(runtimeContext, planning);
          return planning;
        }
      }
    }

    planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
    planning.runtime = await this.codingAgentHost.completePlanning(runtimeContext, planning);
    return planning;
  }
}

const buildRuleBasedFallback = (
  request: PlanningBuildRequest,
  sessionKey: string,
  planningInput: string,
  latencyMs: number
): PlanningBuildResponse => ({
  ...buildRuleBasedPlanning(planningInput, latencyMs),
  sessionKey,
  prompt: request.prompt
});

const resolveSessionKey = (request: PlanningBuildRequest): string => {
  const requested = normalizeSessionKey(request.sessionKey);
  if (requested) {
    return requested;
  }
  const projectId = normalizeSessionKey(request.projectId) ?? "unknown_project";
  const taskId = normalizeSessionKey(request.taskId) ?? "unknown_task";
  if (projectId !== "unknown_project" || taskId !== "unknown_task") {
    return `project_${projectId}__task_${taskId}`;
  }
  return `anonymous_${Date.now()}`;
};

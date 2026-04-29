import type { PiAgentConfig } from "../config.js";
import type { AgentSessionRuntime } from "../core/agent-session-runtime.js";
import { createAgentSessionRuntime } from "../core/sdk.js";
import { createPlanningProvider } from "../providers/provider-registry.js";
import { PiAgentError, ensurePlanningResponse, normalizeSessionKey, type PlanningBuildRequest, type PlanningBuildResponse } from "./planning-schema.js";
import { buildMockPlanning, buildRuleBasedPlanning } from "./rule-based-planner.js";

export class PlanningService {
  private readonly agentSessionRuntime: AgentSessionRuntime;

  constructor(private readonly config: PiAgentConfig) {
    this.agentSessionRuntime = createAgentSessionRuntime(config);
  }

  async buildPlanning(request: PlanningBuildRequest): Promise<PlanningBuildResponse> {
    const sessionKey = resolveSessionKey(request);
    return this.agentSessionRuntime.runPlanning(request, sessionKey, async (planningInput) => {
      const startedAt = Date.now();
      if (this.config.mode === "mock") {
        return { ...buildMockPlanning(request.prompt, Date.now() - startedAt), sessionKey };
      }

      if (this.config.mode === "llm") {
        const provider = createPlanningProvider(this.config);
        if (provider?.isEnabled()) {
          try {
            const providerPlanning = await provider.buildPlanning(planningInput);
            return ensurePlanningResponse(providerPlanning, sessionKey, request.prompt, Date.now() - startedAt);
          } catch (error) {
            if (error instanceof PiAgentError && error.code === "PI_PROVIDER_DISABLED") {
              return buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
            }
            return buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
          }
        }
      }

      return buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
    });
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

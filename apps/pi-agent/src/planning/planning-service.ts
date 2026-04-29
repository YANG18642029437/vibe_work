import type { PiAgentConfig } from "../config.js";
import { createPlanningProvider } from "../providers/provider-registry.js";
import { TranscriptStore } from "../sessions/transcript-store.js";
import { PiAgentError, ensurePlanningResponse, normalizeSessionKey, type PlanningBuildRequest, type PlanningBuildResponse } from "./planning-schema.js";
import { buildMockPlanning, buildRuleBasedPlanning } from "./rule-based-planner.js";

export class PlanningService {
  private readonly transcriptStore: TranscriptStore;

  constructor(private readonly config: PiAgentConfig) {
    this.transcriptStore = new TranscriptStore(config.transcriptDir);
  }

  async buildPlanning(request: PlanningBuildRequest): Promise<PlanningBuildResponse> {
    const startedAt = Date.now();
    const sessionKey = resolveSessionKey(request);
    const planningInput = buildPlanningInput(request);
    let planning: PlanningBuildResponse;
    if (this.config.mode === "mock") {
      planning = { ...buildMockPlanning(request.prompt, Date.now() - startedAt), sessionKey };
      await this.appendTranscriptSafe(sessionKey, request.prompt, planning);
      return planning;
    }

    if (this.config.mode === "llm") {
      const provider = createPlanningProvider(this.config);
      if (provider?.isEnabled()) {
        try {
          const providerPlanning = await provider.buildPlanning(planningInput);
          planning = ensurePlanningResponse(providerPlanning, sessionKey, request.prompt, Date.now() - startedAt);
          await this.appendTranscriptSafe(sessionKey, request.prompt, planning);
          return planning;
        } catch (error) {
          if (error instanceof PiAgentError && error.code === "PI_PROVIDER_DISABLED") {
            planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
            await this.appendTranscriptSafe(sessionKey, request.prompt, planning);
            return planning;
          }
          planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
          await this.appendTranscriptSafe(sessionKey, request.prompt, planning);
          return planning;
        }
      }
    }

    planning = buildRuleBasedFallback(request, sessionKey, planningInput, Date.now() - startedAt);
    await this.appendTranscriptSafe(sessionKey, request.prompt, planning);
    return planning;
  }

  private async appendTranscriptSafe(sessionKey: string, prompt: string, planning: PlanningBuildResponse): Promise<void> {
    try {
      await this.transcriptStore.appendPlanning(sessionKey, prompt, planning);
    } catch (error) {
      // Transcript persistence is best-effort for this phase and must not break planning flow.
      console.warn(`pi-agent transcript append failed: ${(error as Error).message}`);
    }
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

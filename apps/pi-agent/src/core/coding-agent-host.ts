import type { PiAgentConfig } from "../config.js";
import type {
  PlanningBuildRequest,
  PlanningBuildResponse,
  PlanningRuntimeEvent,
  PlanningRuntimeMetadata,
  PlanningRuntimeResource
} from "../planning/planning-schema.js";
import { SessionManager, type ResolvedSession } from "../sessions/session-manager.js";
import { EventBus } from "./event-bus.js";
import { ResourceLoader } from "./resource-loader.js";
import { ToolRegistry } from "./tool-registry.js";

export interface CodingAgentPlanningContext {
  planningInput: string;
  resources: PlanningRuntimeResource[];
  session: ResolvedSession;
  tools: string[];
  events: PlanningRuntimeEvent[];
}

export class CodingAgentHost {
  private readonly resourceLoader: ResourceLoader;
  private readonly sessionManager: SessionManager;
  private readonly toolRegistry = new ToolRegistry();

  constructor(private readonly config: PiAgentConfig) {
    this.resourceLoader = new ResourceLoader(config.resourceDir);
    this.sessionManager = new SessionManager(config.transcriptDir);
  }

  async beginPlanning(request: PlanningBuildRequest, sessionKey: string): Promise<CodingAgentPlanningContext> {
    const eventBus = new EventBus<PlanningRuntimeEvent>();
    const session = await this.sessionManager.resolve(sessionKey);
    eventBus.emit({
      type: "session_start",
      sessionId: session.sessionId,
      sessionKey: session.sessionKey
    });

    const systemPrompt = await this.resourceLoader.loadSystemPrompt();
    eventBus.emit({
      type: "resource_loaded",
      name: "system_prompt",
      path: systemPrompt.resource.path,
      loaded: systemPrompt.resource.loaded
    });

    const tools = this.toolRegistry.listPlanningTools();
    eventBus.emit({
      type: "tool_registry_ready",
      tools
    });

    return {
      planningInput: buildPlanningInput(request, systemPrompt.content, tools),
      resources: [systemPrompt.resource],
      session,
      tools,
      events: eventBus.drain()
    };
  }

  async completePlanning(context: CodingAgentPlanningContext, planning: PlanningBuildResponse): Promise<PlanningRuntimeMetadata> {
    await this.sessionManager.appendPlanning(context.session, planning.prompt, planning);
    const events: PlanningRuntimeEvent[] = [
      ...context.events,
      {
        type: "planning_result",
        sessionId: context.session.sessionId,
        sessionKey: context.session.sessionKey,
        strategy: planning.strategy
      }
    ];
    return {
      sessionId: context.session.sessionId,
      sessionKey: context.session.sessionKey,
      events,
      resources: context.resources,
      tools: context.tools
    };
  }
}

const buildPlanningInput = (request: PlanningBuildRequest, systemPrompt: string, tools: string[]): string => {
  const lines = [];
  if (systemPrompt.trim().length > 0) {
    lines.push(`系统提示:\n${trimForPlanning(systemPrompt, 1000)}`);
  }
  lines.push(`用户需求: ${request.prompt}`);
  if (request.projectId) {
    lines.push(`项目ID: ${request.projectId}`);
  }
  if (request.taskId) {
    lines.push(`任务ID: ${request.taskId}`);
  }
  lines.push(`可用工具: ${tools.join(", ")}`);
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
    return trimForPlanning(value, 500);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return trimForPlanning(JSON.stringify(value.slice(0, 5)), 500);
  }
  if (typeof value === "object") {
    return trimForPlanning(JSON.stringify(value), 500);
  }
  return "";
};

const trimForPlanning = (value: string, maxLength: number): string => {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}...` : normalized;
};

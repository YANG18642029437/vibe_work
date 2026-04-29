import { randomUUID } from "node:crypto";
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
import { ToolRegistry, type PlanningToolDefinition } from "./tool-registry.js";

interface PlanningTurn {
  eventBus: EventBus<PlanningRuntimeEvent>;
  prompt: string;
  resources: PlanningRuntimeResource[];
  session: ResolvedSession;
  startedAt: number;
  toolDefinitions: PlanningToolDefinition[];
  tools: string[];
  turnId: string;
}

export interface PlanningTurnStart {
  planningInput: string;
  turn: PlanningTurn;
}

const createTurnId = (): string => randomUUID().slice(0, 8);

export class AgentSession {
  constructor(
    private readonly sessionKey: string,
    private readonly sessionManager: SessionManager,
    private readonly resourceLoader: ResourceLoader,
    private readonly toolRegistry: ToolRegistry
  ) {}

  async startTurn(request: PlanningBuildRequest): Promise<PlanningTurnStart> {
    const eventBus = new EventBus<PlanningRuntimeEvent>();
    const session = await this.sessionManager.resolve(this.sessionKey);
    const systemPrompt = await this.resourceLoader.loadSystemPrompt();
    const toolDefinitions = this.toolRegistry.listPlanningToolDefinitions();
    const tools = this.toolRegistry.listPlanningTools();
    const turnId = createTurnId();
    const startedAt = Date.now();

    eventBus.emit({
      type: "session_start",
      sessionId: session.sessionId,
      sessionKey: session.sessionKey
    });
    eventBus.emit({
      type: "resource_loaded",
      name: "system_prompt",
      path: systemPrompt.resource.path,
      loaded: systemPrompt.resource.loaded
    });
    eventBus.emit({
      type: "tool_registry_ready",
      tools
    });
    eventBus.emit({
      type: "turn_start",
      turnId,
      sessionId: session.sessionId,
      sessionKey: session.sessionKey
    });

    const turn: PlanningTurn = {
      eventBus,
      prompt: request.prompt,
      resources: [systemPrompt.resource],
      session,
      startedAt,
      toolDefinitions,
      tools,
      turnId
    };

    return {
      planningInput: buildPlanningInput(request, systemPrompt.content, tools, toolDefinitions),
      turn
    };
  }

  async finishTurn(turn: PlanningTurn, planning: PlanningBuildResponse): Promise<PlanningRuntimeMetadata> {
    await this.sessionManager.appendPlanning(turn.session, turn.prompt, planning);
    turn.eventBus.emit({
      type: "planning_result",
      sessionId: turn.session.sessionId,
      sessionKey: turn.session.sessionKey,
      strategy: planning.strategy,
      turnId: turn.turnId
    });
    turn.eventBus.emit({
      type: "turn_end",
      sessionId: turn.session.sessionId,
      sessionKey: turn.session.sessionKey,
      turnId: turn.turnId,
      latencyMs: Math.max(0, Date.now() - turn.startedAt)
    });
    return {
      sessionId: turn.session.sessionId,
      sessionKey: turn.session.sessionKey,
      events: turn.eventBus.drain(),
      resources: turn.resources,
      tools: turn.tools
    };
  }
}

const buildPlanningInput = (
  request: PlanningBuildRequest,
  systemPrompt: string,
  tools: string[],
  toolDefinitions: PlanningToolDefinition[]
): string => {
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
  lines.push(
    `工具执行边界: 你不能假设在 pi-agent 宿主机直接读写文件或执行 shell，所有工具都必须映射到 task sandbox 的 control-plane API。`
  );
  lines.push(`工具映射: ${formatToolDefinitions(toolDefinitions)}`);
  const context = summarizeContext(request.context);
  if (context) {
    lines.push(`任务上下文: ${context}`);
  }
  return lines.join("\n");
};

const formatToolDefinitions = (definitions: PlanningToolDefinition[]): string => {
  return definitions
    .map((tool) => `${tool.name} -> ${tool.invocationHint}`)
    .join("; ");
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

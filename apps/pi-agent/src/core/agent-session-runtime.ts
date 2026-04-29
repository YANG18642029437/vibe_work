import type { PlanningBuildRequest, PlanningBuildResponse } from "../planning/planning-schema.js";
import { SessionManager } from "../sessions/session-manager.js";
import { AgentSession } from "./agent-session.js";
import { ResourceLoader } from "./resource-loader.js";
import { ToolRegistry } from "./tool-registry.js";

type PlanningExecutor = (planningInput: string) => Promise<PlanningBuildResponse>;

export class AgentSessionRuntime {
  private readonly sessions = new Map<string, AgentSession>();

  constructor(
    private readonly sessionManager: SessionManager,
    private readonly resourceLoader: ResourceLoader,
    private readonly toolRegistry: ToolRegistry
  ) {}

  async runPlanning(
    request: PlanningBuildRequest,
    sessionKey: string,
    executor: PlanningExecutor
  ): Promise<PlanningBuildResponse> {
    const session = this.getSession(sessionKey);
    const started = await session.startTurn(request);
    const planning = await executor(started.planningInput);
    planning.runtime = await session.finishTurn(started.turn, planning);
    return planning;
  }

  private getSession(sessionKey: string): AgentSession {
    const existing = this.sessions.get(sessionKey);
    if (existing) {
      return existing;
    }
    const created = new AgentSession(sessionKey, this.sessionManager, this.resourceLoader, this.toolRegistry);
    this.sessions.set(sessionKey, created);
    return created;
  }
}

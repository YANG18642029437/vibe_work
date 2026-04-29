export type PlanningMode = "pi-llm" | "pi-rule-based" | "pi-mock";

export interface PlanningCodeReference {
  path: string;
  source: string;
}

export interface PlanningRuntimeResource {
  type: "system_prompt";
  path: string;
  loaded: boolean;
}

export interface PlanningRuntimeEvent {
  type: "session_start" | "resource_loaded" | "tool_registry_ready" | "turn_start" | "planning_result" | "turn_end";
  sessionId?: string;
  sessionKey?: string;
  name?: string;
  path?: string;
  loaded?: boolean;
  tools?: string[];
  strategy?: string;
  turnId?: string;
  latencyMs?: number;
}

export interface PlanningRuntimeMetadata {
  sessionId: string;
  sessionKey: string;
  events: PlanningRuntimeEvent[];
  resources: PlanningRuntimeResource[];
  tools: string[];
}

export interface PlanningBuildRequest {
  projectId?: string;
  taskId?: string;
  prompt: string;
  sessionKey?: string;
  context?: Record<string, unknown>;
}

export interface PlanningBuildResponse {
  mode: PlanningMode;
  sessionKey: string;
  prompt: string;
  strategy: string;
  steps: string[];
  command: string;
  codeReferences: PlanningCodeReference[];
  provider?: string;
  model?: string;
  latencyMs: number;
  runtime?: PlanningRuntimeMetadata;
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
const SESSION_KEY_PATTERN = /[^a-zA-Z0-9._-]+/g;

export const normalizeSessionKey = (value: unknown): string | undefined => {
  const normalized = normalizeText(value);
  if (!normalized) {
    return undefined;
  }
  return normalized.replace(SESSION_KEY_PATTERN, "_");
};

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
    sessionKey: normalizeSessionKey(payload.sessionKey),
    context: payload.context && typeof payload.context === "object" && !Array.isArray(payload.context)
      ? (payload.context as Record<string, unknown>)
      : undefined
  };
};

export const ensurePlanningResponse = (
  candidate: Omit<PlanningBuildResponse, "prompt" | "latencyMs" | "sessionKey" | "codeReferences" | "runtime"> & { codeReferences?: PlanningCodeReference[] },
  sessionKey: string,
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
    sessionKey,
    prompt,
    command: candidate.command.trim(),
    steps: candidate.steps.map((step) => step.trim()).filter(Boolean),
    codeReferences: normalizeCodeReferences(candidate.codeReferences, candidate.command),
    latencyMs
  };
};

const normalizeCodeReferences = (references: PlanningCodeReference[] | undefined, command: string): PlanningCodeReference[] => {
  const normalized = dedupeCodeReferences((references ?? []).map((reference) => ({
    path: normalizeText(reference.path) ?? "",
    source: normalizeText(reference.source) ?? "pi_agent_planning"
  })));
  if (normalized.length > 0) {
    return normalized;
  }
  return inferCodeReferencesFromCommand(command);
};

const dedupeCodeReferences = (references: PlanningCodeReference[]): PlanningCodeReference[] => {
  const seen = new Set<string>();
  const output: PlanningCodeReference[] = [];
  for (const reference of references) {
    if (!reference.path) {
      continue;
    }
    const key = `${reference.path}::${reference.source}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    output.push(reference);
  }
  return output;
};

const inferCodeReferencesFromCommand = (command: string): PlanningCodeReference[] => {
  if (!hasText(command)) {
    return [];
  }
  const knownPaths = ["index.html", "README.md", "package.json", "src/main.ts"];
  const references = knownPaths
    .filter((path) => command.includes(path))
    .map((path) => ({ path, source: "planning.command" }));
  return dedupeCodeReferences(references);
};

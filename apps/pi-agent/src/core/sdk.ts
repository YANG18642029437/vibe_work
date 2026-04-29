import type { PiAgentConfig } from "../config.js";
import { SessionManager } from "../sessions/session-manager.js";
import { AgentSessionRuntime } from "./agent-session-runtime.js";
import { ResourceLoader } from "./resource-loader.js";
import { ToolRegistry } from "./tool-registry.js";

export const createAgentSessionRuntime = (config: PiAgentConfig): AgentSessionRuntime => {
  return new AgentSessionRuntime(
    new SessionManager(config.transcriptDir),
    new ResourceLoader(config.resourceDir),
    new ToolRegistry()
  );
};

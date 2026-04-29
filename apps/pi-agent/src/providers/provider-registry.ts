import type { PiAgentConfig } from "../config.js";
import { OpenAiCompatibleProvider } from "./openai-compatible-provider.js";

export const createPlanningProvider = (config: PiAgentConfig): OpenAiCompatibleProvider | null => {
  if (config.provider !== "openai-compatible") {
    return null;
  }
  return new OpenAiCompatibleProvider(config);
};

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PlanningRuntimeResource } from "../planning/planning-schema.js";

export interface LoadedSystemPrompt {
  content: string;
  resource: PlanningRuntimeResource;
}

export class ResourceLoader {
  constructor(private readonly resourceDir: string) {}

  async loadSystemPrompt(): Promise<LoadedSystemPrompt> {
    const systemPromptPath = path.join(this.resourceDir, "SYSTEM.md");
    try {
      return {
        content: await readFile(systemPromptPath, "utf8"),
        resource: {
          type: "system_prompt",
          path: systemPromptPath,
          loaded: true
        }
      };
    } catch {
      return {
        content: "",
        resource: {
          type: "system_prompt",
          path: systemPromptPath,
          loaded: false
        }
      };
    }
  }
}

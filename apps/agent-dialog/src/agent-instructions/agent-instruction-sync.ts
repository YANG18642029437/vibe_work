import { RuntimeConfigStore } from "../runtime-config/runtime-config-store";
import type { RuntimeConfigRecord } from "../runtime-config/runtime-config-types";
import type { WorkspaceSystemPromptResult } from "./workspace-system-prompt";

export async function upsertWorkspaceSystemPromptConfig(
  stateRoot: string,
  prompt: WorkspaceSystemPromptResult,
  updatedAt = new Date().toISOString()
): Promise<RuntimeConfigRecord> {
  return await new RuntimeConfigStore(stateRoot).upsert(workspaceSystemPromptConfigRecord(prompt, updatedAt));
}

export function upsertWorkspaceSystemPromptConfigSync(
  stateRoot: string,
  prompt: WorkspaceSystemPromptResult,
  updatedAt = new Date().toISOString()
): RuntimeConfigRecord {
  return new RuntimeConfigStore(stateRoot).upsertSync(workspaceSystemPromptConfigRecord(prompt, updatedAt));
}

function workspaceSystemPromptConfigRecord(
  prompt: WorkspaceSystemPromptResult,
  updatedAt: string
): RuntimeConfigRecord {
  return {
    configType: "agent.system_prompt",
    configData: {
      configKey: "workspace-system-prompt",
      promptFile: ".agent-state/agent-instructions/workspace-system-prompt.md",
      content: prompt.content,
      contentSha256: prompt.contentSha256,
      sections: [
        {
          sectionKey: "workspace-skills",
          title: "Workspace Skills",
          source: "skill_center"
        }
      ],
      updatedAt
    },
    restorePolicy: "sandbox_local",
    sync: {
      status: "unsynced"
    }
  };
}

import type { ControlPlaneCallbackConfig } from "../control-plane/control-plane-callback-client";
import { ControlPlaneCallbackClient } from "../control-plane/control-plane-callback-client";
import { upsertWorkspaceSystemPromptConfig } from "../agent-instructions/agent-instruction-sync";
import { rebuildWorkspaceSystemPrompt } from "../agent-instructions/workspace-system-prompt";
import { RuntimeConfigStore } from "../runtime-config/runtime-config-store";
import type { RuntimeConfigRecord } from "../runtime-config/runtime-config-types";
import { ControlPlaneSkillClient } from "./control-plane-skill-client";
import { rebuildSkillIndex } from "./skill-index";
import { installSkillPackage } from "./skill-package-installer";
import { SkillRegistryStore } from "./skill-registry-store";
import type { AgentSkillSummary, InstalledSkillRecord } from "./skill-types";
import { randomUUID } from "node:crypto";

export interface AgentSkillCatalog {
  source: "control_plane" | "unconfigured";
  message?: string;
  skills: AgentSkillSummary[];
}

export interface ListAvailableSkillsInput {
  sessionId?: string;
  stateRoot?: string;
}

export interface InstallSkillInput {
  sessionId: string;
  workspacePath: string;
  stateRoot: string;
  skillCode: string;
  version?: string;
}

export interface InstallSkillResult {
  sessionId: string;
  installed: InstalledSkillRecord;
  runtimeConfigs: RuntimeConfigRecord[];
}

export interface AgentSkillService {
  listAvailableSkills(input?: ListAvailableSkillsInput): Promise<AgentSkillCatalog>;
  installSkill(input: InstallSkillInput): Promise<InstallSkillResult>;
}

export class DefaultAgentSkillService implements AgentSkillService {
  constructor(
    private readonly client: ControlPlaneSkillClient,
    private readonly callback?: ControlPlaneCallbackConfig
  ) {}

  async listAvailableSkills(input: ListAvailableSkillsInput = {}): Promise<AgentSkillCatalog> {
    if (!this.client.isConfigured()) {
      return {
        source: "unconfigured",
        message: "control-plane base URL is not configured",
        skills: []
      };
    }
    const catalog = await this.client.listSkills();
    const installed = input.stateRoot ? await new SkillRegistryStore(input.stateRoot).list() : [];
    return {
      source: "control_plane",
      skills: catalog.map((item) => {
        const local = installed.find((record) => record.skillCode === item.skillCode);
        const updateAvailable = Boolean(local && (local.versionName !== item.latestVersionName || local.sha256 !== item.sha256));
        return {
          ...item,
          installed: Boolean(local),
          ...(local ? { installedVersionName: local.versionName } : {}),
          updateAvailable,
          installStatus: local ? (updateAvailable ? "update_available" : "installed") : "not_installed"
        };
      })
    };
  }

  async installSkill(input: InstallSkillInput): Promise<InstallSkillResult> {
    if (!this.client.isConfigured()) {
      throw new Error("CONTROL_PLANE_SKILL_CLIENT_UNCONFIGURED");
    }
    const resolved = await this.client.resolveSkill(input.skillCode, input.version);
    const zipBytes = await this.client.downloadArtifact(resolved.artifactId, resolved.downloadUrl);
    const paths = await installSkillPackage({
      workspacePath: input.workspacePath,
      stateRoot: input.stateRoot,
      skillCode: resolved.skillCode,
      zipBytes,
      expectedSha256: resolved.sha256
    });
    const installed: InstalledSkillRecord = {
      skillCode: resolved.skillCode,
      displayName: resolved.displayName,
      description: resolved.description,
      sourceType: resolved.sourceType,
      category: resolved.category,
      versionName: resolved.versionName,
      artifactId: resolved.artifactId,
      sha256: resolved.sha256,
      installPath: paths.installPath,
      entryPath: paths.entryPath,
      source: "control_plane",
      installedAt: new Date().toISOString()
    };

    const registry = new SkillRegistryStore(input.stateRoot);
    await registry.upsert(installed);
    await rebuildSkillIndex(input.workspacePath, await registry.list());
    const prompt = await rebuildWorkspaceSystemPrompt(input.stateRoot);

    const runtimeConfigs: RuntimeConfigRecord[] = [];
    runtimeConfigs.push(await upsertSkillInstallationConfig(input.stateRoot, installed));
    runtimeConfigs.push(await upsertWorkspaceSystemPromptConfig(input.stateRoot, prompt));
    await syncRuntimeConfigs(input.stateRoot, runtimeConfigs, this.callback);
    return {
      sessionId: input.sessionId,
      installed,
      runtimeConfigs: await new RuntimeConfigStore(input.stateRoot).list()
    };
  }
}

async function upsertSkillInstallationConfig(
  stateRoot: string,
  installed: InstalledSkillRecord
): Promise<RuntimeConfigRecord> {
  return await new RuntimeConfigStore(stateRoot).upsert({
    configType: "skill.installation",
    configData: {
      configKey: installed.skillCode,
      ...installed
    },
    restorePolicy: "sandbox_local",
    sync: {
      status: "unsynced"
    }
  });
}

async function syncRuntimeConfigs(
  stateRoot: string,
  configs: RuntimeConfigRecord[],
  callback: ControlPlaneCallbackConfig | undefined
): Promise<void> {
  const client = new ControlPlaneCallbackClient(callback ?? { timeoutMs: 3000 });
  const store = new RuntimeConfigStore(stateRoot);
  if (!client.enabled()) {
    for (const config of configs) {
      await store.upsert({
        ...config,
        sync: {
          status: "disabled",
          lastSyncError: "callback disabled"
        }
      });
    }
    return;
  }
  const occurredAt = new Date().toISOString();
  try {
    const response = await client.send({
      schemaVersion: 1,
      source: {
        agentDialogInstanceId: "agent-dialog"
      },
      events: configs.map((config) => ({
        eventId: `evt_${randomUUID()}`,
        eventType: "runtime_config_changed",
        occurredAt,
        payload: {
          configType: config.configType,
          configData: config.configData,
          restorePolicy: config.restorePolicy
        }
      }))
    });
    if (!Boolean((response as { accepted?: boolean }).accepted)) {
      throw new Error((response as { message?: string }).message ?? "runtime config callback rejected");
    }
    for (const config of configs) {
      await store.upsert({
        ...config,
        sync: {
          status: "synced",
          lastSyncedAt: new Date().toISOString()
        }
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "runtime config callback failed";
    for (const config of configs) {
      await store.upsert({
        ...config,
        sync: {
          status: "failed",
          lastSyncError: message
        }
      });
    }
  }
}

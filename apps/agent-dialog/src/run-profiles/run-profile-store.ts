import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RunProfileIndex, RunProfileRuntimeState, RunProfileRuntimeStateRecord } from "./run-profile-types";

const SCHEMA_VERSION = 1;

export class RunProfileStore {
  constructor(private readonly stateRoot: string) {}

  async getIndex(): Promise<RunProfileIndex> {
    try {
      const parsed = JSON.parse(await readFile(this.indexPath(), "utf8")) as Partial<RunProfileIndex>;
      return {
        schemaVersion: SCHEMA_VERSION,
        generatedBy: typeof parsed.generatedBy === "string" ? parsed.generatedBy : "vibe-work-workspace-preview",
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles.filter(isRunProfile) : []
      };
    } catch {
      return this.emptyIndex();
    }
  }

  async saveIndex(index: RunProfileIndex): Promise<RunProfileIndex> {
    const next: RunProfileIndex = {
      schemaVersion: SCHEMA_VERSION,
      generatedBy: index.generatedBy || "vibe-work-workspace-preview",
      updatedAt: index.updatedAt || new Date().toISOString(),
      profiles: index.profiles.filter(isRunProfile)
    };
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.indexPath(), `${JSON.stringify(next, null, 2)}\n`);
    return next;
  }

  async getRuntimeState(): Promise<RunProfileRuntimeState> {
    try {
      const parsed = JSON.parse(await readFile(this.runtimeStatePath(), "utf8")) as Partial<RunProfileRuntimeState>;
      return {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        profiles: isRecord(parsed.profiles)
          ? Object.fromEntries(
              Object.entries(parsed.profiles).filter(([, value]) => isRuntimeStateRecord(value))
            )
          : {}
      };
    } catch {
      return this.emptyRuntimeState();
    }
  }

  async upsertRuntimeState(
    profileId: string,
    record: RunProfileRuntimeStateRecord
  ): Promise<RunProfileRuntimeStateRecord> {
    const current = await this.getRuntimeState();
    const nextRecord: RunProfileRuntimeStateRecord = {
      ...record,
      profileId,
      updatedAt: record.updatedAt || new Date().toISOString(),
      logs: record.logs.slice(-1000)
    };
    const next: RunProfileRuntimeState = {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: nextRecord.updatedAt,
      profiles: {
        ...current.profiles,
        [profileId]: nextRecord
      }
    };
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.runtimeStatePath(), `${JSON.stringify(next, null, 2)}\n`);
    return nextRecord;
  }

  private emptyIndex(): RunProfileIndex {
    return {
      schemaVersion: SCHEMA_VERSION,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: new Date().toISOString(),
      profiles: []
    };
  }

  private emptyRuntimeState(): RunProfileRuntimeState {
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      profiles: {}
    };
  }

  private baseDir(): string {
    return join(this.stateRoot, "run-profiles");
  }

  private indexPath(): string {
    return join(this.baseDir(), "index.json");
  }

  private runtimeStatePath(): string {
    return join(this.baseDir(), "runtime-state.json");
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function isRunProfile(value: unknown): value is RunProfileIndex["profiles"][number] {
  if (!value || typeof value !== "object") {
    return false;
  }
  const profile = value as Partial<RunProfileIndex["profiles"][number]>;
  return typeof profile.profileId === "string"
    && typeof profile.name === "string"
    && typeof profile.type === "string"
    && typeof profile.cwd === "string"
    && typeof profile.startCommand === "string"
    && Array.isArray(profile.ports)
    && Boolean(profile.healthCheck)
    && typeof profile.healthCheck === "object"
    && typeof profile.runMode === "string";
}

function isRuntimeStateRecord(value: unknown): value is RunProfileRuntimeStateRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Partial<RunProfileRuntimeStateRecord>;
  return typeof record.profileId === "string"
    && typeof record.status === "string"
    && typeof record.updatedAt === "string"
    && Array.isArray(record.logs);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { InstalledSkillRecord, SkillRegistryIndex } from "./skill-types";

const SCHEMA_VERSION = 1;

export class SkillRegistryStore {
  constructor(private readonly stateRoot: string) {}

  async list(): Promise<InstalledSkillRecord[]> {
    return (await this.readIndex()).skills;
  }

  async upsert(record: InstalledSkillRecord): Promise<void> {
    const current = await this.readIndex();
    const skills = [
      ...current.skills.filter((item) => item.skillCode !== record.skillCode),
      record
    ].sort((left, right) => left.skillCode.localeCompare(right.skillCode));
    await this.writeIndex({ schemaVersion: SCHEMA_VERSION, skills });
  }

  private async readIndex(): Promise<SkillRegistryIndex> {
    try {
      const parsed = JSON.parse(await readFile(this.indexPath(), "utf8")) as Partial<SkillRegistryIndex>;
      return {
        schemaVersion: SCHEMA_VERSION,
        skills: Array.isArray(parsed.skills) ? parsed.skills.filter(isInstalledSkillRecord) : []
      };
    } catch {
      return { schemaVersion: SCHEMA_VERSION, skills: [] };
    }
  }

  private async writeIndex(index: SkillRegistryIndex): Promise<void> {
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.indexPath(), `${JSON.stringify(index, null, 2)}\n`);
  }

  private baseDir(): string {
    return join(this.stateRoot, "skills");
  }

  private indexPath(): string {
    return join(this.baseDir(), "registry.lock.json");
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function isInstalledSkillRecord(value: unknown): value is InstalledSkillRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Partial<InstalledSkillRecord>;
  return typeof record.skillCode === "string"
    && typeof record.displayName === "string"
    && typeof record.description === "string"
    && (record.sourceType === "official" || record.sourceType === "community")
    && typeof record.versionName === "string"
    && typeof record.sha256 === "string"
    && typeof record.installPath === "string"
    && typeof record.entryPath === "string";
}

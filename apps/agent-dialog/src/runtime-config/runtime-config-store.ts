import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RuntimeConfigIndex, RuntimeConfigRecord } from "./runtime-config-types";

const SCHEMA_VERSION = 1;

export class RuntimeConfigStore {
  constructor(private readonly stateRoot: string) {}

  async list(): Promise<RuntimeConfigRecord[]> {
    const index = await this.readIndex();
    return index.configs;
  }

  async upsert(record: RuntimeConfigRecord): Promise<RuntimeConfigRecord> {
    const now = new Date().toISOString();
    const next = { ...record, updatedAt: record.updatedAt ?? now };
    const index = await this.readIndex();
    const configs = [
      ...index.configs.filter(
        (item) => item.configType !== next.configType || item.configData.configKey !== next.configData.configKey
      ),
      next
    ];
    await this.writeIndex({ schemaVersion: SCHEMA_VERSION, configs });
    await this.writeRecord(next);
    return next;
  }

  upsertSync(record: RuntimeConfigRecord): RuntimeConfigRecord {
    const now = new Date().toISOString();
    const next = { ...record, updatedAt: record.updatedAt ?? now };
    const index = this.readIndexSync();
    const configs = [
      ...index.configs.filter(
        (item) => item.configType !== next.configType || item.configData.configKey !== next.configData.configKey
      ),
      next
    ];
    this.writeIndexSync({ schemaVersion: SCHEMA_VERSION, configs });
    this.writeRecordSync(next);
    return next;
  }

  private async readIndex(): Promise<RuntimeConfigIndex> {
    try {
      const parsed = JSON.parse(await readFile(this.indexPath(), "utf8")) as Partial<RuntimeConfigIndex>;
      return {
        schemaVersion: SCHEMA_VERSION,
        configs: Array.isArray(parsed.configs) ? parsed.configs.filter(isRuntimeConfigRecord) : []
      };
    } catch {
      return { schemaVersion: SCHEMA_VERSION, configs: [] };
    }
  }

  private async writeIndex(index: RuntimeConfigIndex): Promise<void> {
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.indexPath(), `${JSON.stringify(index, null, 2)}\n`);
  }

  private async writeRecord(record: RuntimeConfigRecord): Promise<void> {
    const dir = join(this.baseDir(), hasPlaintextSecret(record) ? "secrets" : "safe");
    await mkdir(dir, { recursive: true });
    await atomicWrite(join(dir, `${filePart(record.configType)}.${filePart(record.configData.configKey)}.json`), `${JSON.stringify(record, null, 2)}\n`);
  }

  private readIndexSync(): RuntimeConfigIndex {
    try {
      const parsed = JSON.parse(readFileSync(this.indexPath(), "utf8")) as Partial<RuntimeConfigIndex>;
      return {
        schemaVersion: SCHEMA_VERSION,
        configs: Array.isArray(parsed.configs) ? parsed.configs.filter(isRuntimeConfigRecord) : []
      };
    } catch {
      return { schemaVersion: SCHEMA_VERSION, configs: [] };
    }
  }

  private writeIndexSync(index: RuntimeConfigIndex): void {
    mkdirSync(this.baseDir(), { recursive: true });
    atomicWriteSync(this.indexPath(), `${JSON.stringify(index, null, 2)}\n`);
  }

  private writeRecordSync(record: RuntimeConfigRecord): void {
    const dir = join(this.baseDir(), hasPlaintextSecret(record) ? "secrets" : "safe");
    mkdirSync(dir, { recursive: true });
    atomicWriteSync(join(dir, `${filePart(record.configType)}.${filePart(record.configData.configKey)}.json`), `${JSON.stringify(record, null, 2)}\n`);
  }

  private baseDir(): string {
    return join(this.stateRoot, "runtime-configs");
  }

  private indexPath(): string {
    return join(this.baseDir(), "index.json");
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

function atomicWriteSync(path: string, content: string): void {
  const tempPath = `${path}.tmp`;
  writeFileSync(tempPath, content, "utf8");
  renameSync(tempPath, path);
}

function hasPlaintextSecret(record: RuntimeConfigRecord): boolean {
  return typeof record.configData.secret === "string" && record.configData.secret.length > 0;
}

function isRuntimeConfigRecord(value: unknown): value is RuntimeConfigRecord {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<RuntimeConfigRecord>;
  return typeof candidate.configType === "string"
    && Boolean(candidate.configData)
    && typeof candidate.configData === "object"
    && typeof (candidate.configData as { configKey?: unknown }).configKey === "string"
    && typeof candidate.restorePolicy === "string"
    && Boolean(candidate.sync)
    && typeof candidate.sync === "object";
}

function filePart(value: string): string {
  const normalized = value.trim().replace(/[^A-Za-z0-9._-]/g, "_");
  return normalized || "default";
}

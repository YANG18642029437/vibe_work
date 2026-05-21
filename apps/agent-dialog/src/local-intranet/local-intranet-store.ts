import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { LocalIntranetConfig, LocalIntranetRequestLogItem } from "./local-intranet-types";

const DEFAULT_CONFIG: LocalIntranetConfig = { schemaVersion: 1, enabled: false, allowlist: [] };

export class LocalIntranetStore {
  constructor(private readonly stateRoot: string) {}

  async readConfig(): Promise<LocalIntranetConfig> {
    try {
      const parsed = JSON.parse(await readFile(this.configPath(), "utf8")) as Partial<LocalIntranetConfig>;
      return {
        schemaVersion: 1,
        enabled: Boolean(parsed.enabled),
        allowlist: Array.isArray(parsed.allowlist) ? parsed.allowlist as LocalIntranetConfig["allowlist"] : []
      };
    } catch {
      return DEFAULT_CONFIG;
    }
  }

  async saveConfig(config: LocalIntranetConfig): Promise<LocalIntranetConfig> {
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.configPath(), `${JSON.stringify(config, null, 2)}\n`);
    return config;
  }

  async appendRequestLog(item: LocalIntranetRequestLogItem): Promise<void> {
    await mkdir(this.baseDir(), { recursive: true });
    await writeFile(this.requestsPath(), `${JSON.stringify(item)}\n`, { encoding: "utf8", flag: "a" });
  }

  async listRequestLogs(limit = 50): Promise<LocalIntranetRequestLogItem[]> {
    try {
      const content = await readFile(this.requestsPath(), "utf8");
      const lines = content.trim().split("\n").filter(Boolean);
      return lines.slice(-limit).map((line) => JSON.parse(line) as LocalIntranetRequestLogItem);
    } catch {
      return [];
    }
  }

  private baseDir() {
    return join(this.stateRoot, "local-intranet");
  }

  private configPath() {
    return join(this.baseDir(), "config.json");
  }

  private requestsPath() {
    return join(this.baseDir(), "requests.jsonl");
  }
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tempPath = `${path}.tmp`;
  await writeFile(tempPath, content, "utf8");
  await rename(tempPath, path);
}

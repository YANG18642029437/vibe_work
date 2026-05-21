import type { AgentDialogControlPlaneConfig } from "../config";
import type { LocalIntranetCliDownloads } from "../local-intranet/local-intranet-types";
import type { ControlPlaneSkillCatalogItem, SkillCategorySummary, SkillSourceType } from "./skill-types";

export interface ControlPlaneSkillResolve {
  skillCode: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  category: SkillCategorySummary;
  versionName: string;
  artifactId: number;
  sha256: string;
  downloadUrl?: string;
}

export interface ControlPlaneLocalIntranetConfig {
  cliDownloads?: LocalIntranetCliDownloads;
}

export interface ControlPlaneLocalIntranetClient {
  isConfigured(): boolean;
  getLocalIntranetConfig(): Promise<ControlPlaneLocalIntranetConfig>;
}

export class ControlPlaneSkillClient {
  constructor(private readonly config: AgentDialogControlPlaneConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.baseUrl);
  }

  async listSkills(): Promise<ControlPlaneSkillCatalogItem[]> {
    const payload = await this.getJson<{ skills: ControlPlaneSkillCatalogItem[] }>("/agent-dialog/skills");
    return Array.isArray(payload.skills) ? payload.skills : [];
  }

  async getLocalIntranetConfig(): Promise<ControlPlaneLocalIntranetConfig> {
    return await this.getJson<ControlPlaneLocalIntranetConfig>("/agent-dialog/local-intranet/config");
  }

  async resolveSkill(skillCode: string, version?: string): Promise<ControlPlaneSkillResolve> {
    const query = version ? `?version=${encodeURIComponent(version)}` : "";
    return await this.getJson<ControlPlaneSkillResolve>(`/agent-dialog/skill/${encodeURIComponent(skillCode)}/resolve${query}`);
  }

  async downloadArtifact(artifactId: number, downloadUrl?: string): Promise<Buffer> {
    const response = await this.request(downloadUrl ?? `/agent-dialog/skill/artifact/${artifactId}/download`);
    if (!response.ok) {
      throw new Error(`control-plane skill download failed: ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  private async getJson<T>(path: string): Promise<T> {
    const response = await this.request(path);
    if (!response.ok) {
      throw new Error(`control-plane skill request failed: ${response.status}`);
    }
    const body = await response.json() as { code?: number; data?: T; message?: string };
    if (body.code !== 0) {
      throw new Error(body.message ?? "control-plane skill request failed");
    }
    return body.data as T;
  }

  private async request(pathOrUrl: string): Promise<Response> {
    if (!this.config.baseUrl) {
      throw new Error("control-plane skill client is not configured");
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      return await fetch(resolveUrl(this.config.baseUrl, pathOrUrl), {
        headers: {
          ...(this.config.token ? { authorization: `Bearer ${this.config.token}` } : {})
        },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
  }
}

function resolveUrl(baseUrl: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  return `${baseUrl.replace(/\/$/, "")}/${pathOrUrl.replace(/^\//, "")}`;
}

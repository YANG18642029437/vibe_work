import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AdmZip from "adm-zip";
import { describe, expect, it } from "vitest";
import { DefaultAgentSkillService } from "../../src/skills/skill-service";
import type { ControlPlaneSkillClient } from "../../src/skills/control-plane-skill-client";

describe("DefaultAgentSkillService", () => {
  it("installs a skill and persists both runtime config records", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "skill-service-workspace-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const zipBytes = buildZip({
      "vibe-work-workspace-preview/SKILL.md": "# 项目预览指导\n"
    });
    const sha = sha256(zipBytes);
    const client = {
      isConfigured: () => true,
      resolveSkill: async () => ({
        skillCode: "vibe-work-workspace-preview",
        displayName: "项目预览指导",
        description: "预览工作空间项目",
        sourceType: "official",
        category: {
          categoryCode: "development_feature",
          displayName: "开发功能"
        },
        versionName: "0.1.0",
        artifactId: 1,
        sha256: sha
      }),
      downloadArtifact: async () => zipBytes
    } as unknown as ControlPlaneSkillClient;

    try {
      const service = new DefaultAgentSkillService(client);
      const result = await service.installSkill({
        sessionId: "adlg_test",
        workspacePath,
        stateRoot,
        skillCode: "vibe-work-workspace-preview"
      });

      expect(result.installed.skillCode).toBe("vibe-work-workspace-preview");
      await expect(readFile(join(workspacePath, ".skills", "vibe-work-workspace-preview", "SKILL.md"), "utf8"))
        .resolves.toContain("项目预览指导");
      const index = JSON.parse(await readFile(join(stateRoot, "runtime-configs", "index.json"), "utf8")) as {
        configs: Array<{ configType: string }>;
      };
      expect(index.configs.map((item) => item.configType).sort()).toEqual([
        "agent.system_prompt",
        "skill.installation"
      ]);
    } finally {
      await rm(workspacePath, { recursive: true, force: true });
    }
  });
});

function buildZip(files: Record<string, string>): Buffer {
  const zip = new AdmZip();
  for (const [path, content] of Object.entries(files)) {
    zip.addFile(path, Buffer.from(content, "utf8"));
  }
  return zip.toBuffer();
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

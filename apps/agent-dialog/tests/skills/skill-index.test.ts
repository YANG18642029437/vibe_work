import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rebuildSkillIndex } from "../../src/skills/skill-index";
import type { InstalledSkillRecord } from "../../src/skills/skill-types";

describe("skill index", () => {
  it("rebuilds .skills/index.yml from installed skill records", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "skill-index-"));
    try {
      const record: InstalledSkillRecord = {
        skillCode: "project-memory-manager",
        displayName: "Project Memory Manager",
        description: "维护项目记忆文档的官方 Skill",
        sourceType: "official",
        category: {
          categoryCode: "development_feature",
          displayName: "开发功能"
        },
        versionName: "0.1.0",
        artifactId: 1,
        sha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        installPath: ".skills/project-memory-manager",
        entryPath: ".skills/project-memory-manager/SKILL.md",
        source: "control_plane",
        installedAt: "2026-05-15T00:00:00.000Z"
      };

      const indexPath = await rebuildSkillIndex(workspacePath, [record], "2026-05-15T00:00:00.000Z");
      const content = await readFile(indexPath, "utf8");

      expect(content).toContain("schemaVersion: 1");
      expect(content).toContain("skillCode: project-memory-manager");
      expect(content).toContain("displayName: Project Memory Manager");
      expect(content).toContain("entryPath: .skills/project-memory-manager/SKILL.md");
    } finally {
      await rm(workspacePath, { recursive: true, force: true });
    }
  });
});

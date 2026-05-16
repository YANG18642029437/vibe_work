import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SkillRegistryStore } from "../../src/skills/skill-registry-store";
import type { InstalledSkillRecord } from "../../src/skills/skill-types";

describe("skill registry store", () => {
  it("writes installed skill records to .agent-state/skills/registry.lock.json", async () => {
    const stateRoot = await mkdtemp(join(tmpdir(), "skill-registry-"));
    try {
      const store = new SkillRegistryStore(stateRoot);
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

      await store.upsert(record);

      await expect(store.list()).resolves.toEqual([record]);
    } finally {
      await rm(stateRoot, { recursive: true, force: true });
    }
  });
});

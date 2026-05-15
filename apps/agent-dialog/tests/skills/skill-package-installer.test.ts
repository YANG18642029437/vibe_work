import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AdmZip from "adm-zip";
import { describe, expect, it } from "vitest";
import { installSkillPackage } from "../../src/skills/skill-package-installer";

describe("skill package installer", () => {
  it("extracts a rooted zip into .skills/<skillCode>/ and writes .gitignore rules", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "skill-install-workspace-"));
    const stateRoot = join(workspacePath, ".agent-state");
    try {
      const zipBytes = buildZip({
        "project-memory-manager/SKILL.md": "# Project Memory Manager\n",
        "project-memory-manager/assets/example.txt": "ok\n"
      });
      const result = await installSkillPackage({
        workspacePath,
        stateRoot,
        skillCode: "project-memory-manager",
        zipBytes,
        expectedSha256: sha256(zipBytes)
      });

      await expect(readFile(join(workspacePath, ".skills", "project-memory-manager", "SKILL.md"), "utf8"))
        .resolves.toContain("Project Memory Manager");
      await expect(readFile(join(workspacePath, ".gitignore"), "utf8"))
        .resolves.toContain(".skills/");
      expect(result.entryPath).toBe(".skills/project-memory-manager/SKILL.md");
    } finally {
      await rm(workspacePath, { recursive: true, force: true });
    }
  });

  it("rejects zip entries that escape the skill root", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "skill-install-unsafe-"));
    const stateRoot = join(workspacePath, ".agent-state");
    try {
      const zip = new AdmZip();
      zip.addFile("safe.txt", Buffer.from("nope", "utf8"));
      zip.addFile("SKILL.md", Buffer.from("# Unsafe\n", "utf8"));
      zip.getEntries()[0]!.entryName = "../escape.txt";
      const zipBytes = zip.toBuffer();

      await expect(installSkillPackage({
        workspacePath,
        stateRoot,
        skillCode: "unsafe-skill",
        zipBytes,
        expectedSha256: sha256(zipBytes)
      })).rejects.toThrow(/unsafe zip entry/i);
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

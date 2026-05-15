import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rebuildWorkspaceSystemPrompt } from "../../src/agent-instructions/workspace-system-prompt";

describe("workspace system prompt", () => {
  it("writes platform runtime instructions under .agent-state", async () => {
    const stateRoot = await mkdtemp(join(tmpdir(), "workspace-system-prompt-"));
    try {
      const result = await rebuildWorkspaceSystemPrompt(stateRoot, "2026-05-15T00:00:00.000Z");

      const content = await readFile(result.promptPath, "utf8");
      const manifest = JSON.parse(await readFile(result.manifestPath, "utf8")) as {
        promptFile: string;
        contentSha256: string;
        sections: Array<{ sectionKey: string }>;
      };

      expect(content).toContain("# Workspace Runtime Instructions");
      expect(content).toContain("## Workspace Skills");
      expect(content).toContain("Skill 索引文件：`.skills/index.yml`");
      expect(manifest.promptFile).toBe(".agent-state/agent-instructions/workspace-system-prompt.md");
      expect(manifest.sections[0]?.sectionKey).toBe("workspace-skills");
      expect(manifest.contentSha256).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      await rm(stateRoot, { recursive: true, force: true });
    }
  });
});

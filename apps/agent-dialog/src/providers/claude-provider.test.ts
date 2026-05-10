import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { providerStateDirs } from "../sessions/runtime-state-store";
import { ensureClaudeConfigInitialized } from "./claude-provider";

const cleanupPaths: string[] = [];

describe("ensureClaudeConfigInitialized", () => {
  afterEach(async () => {
    await Promise.all(cleanupPaths.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  it("copies host Claude settings into project state when missing", async () => {
    const sourceRoot = await tempDir();
    const stateRoot = await tempDir();
    await writeFile(join(sourceRoot, "settings.json"), "{\"env\":{\"ANTHROPIC_BASE_URL\":\"http://local\"}}\n", "utf8");

    await ensureClaudeConfigInitialized(stateRoot, sourceRoot);

    const targetSettings = await readFile(join(providerStateDirs(stateRoot).claude, "settings.json"), "utf8");
    expect(targetSettings).toContain("ANTHROPIC_BASE_URL");
  });

  it("keeps existing project Claude settings", async () => {
    const sourceRoot = await tempDir();
    const stateRoot = await tempDir();
    const targetDir = providerStateDirs(stateRoot).claude;
    await writeFile(join(sourceRoot, "settings.json"), "{\"source\":true}\n", "utf8");
    await ensureClaudeConfigInitialized(stateRoot, sourceRoot);
    await writeFile(join(targetDir, "settings.json"), "{\"project\":true}\n", "utf8");

    await ensureClaudeConfigInitialized(stateRoot, sourceRoot);

    await expect(readFile(join(targetDir, "settings.json"), "utf8")).resolves.toContain("\"project\":true");
  });

  it("does nothing when host Claude settings are absent", async () => {
    const sourceRoot = await tempDir();
    const stateRoot = await tempDir();

    await ensureClaudeConfigInitialized(stateRoot, sourceRoot);

    await expect(readFile(join(providerStateDirs(stateRoot).claude, "settings.json"), "utf8")).rejects.toThrow();
  });
});

async function tempDir(): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), "vibe-work-claude-provider-"));
  cleanupPaths.push(path);
  return path;
}

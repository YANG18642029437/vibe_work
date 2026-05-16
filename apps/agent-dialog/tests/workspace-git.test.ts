import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ensureWorkspaceGitRepository,
  getWorkspaceGitDiff,
  getWorkspaceGitLog,
  writeGitRemoteState
} from "../src/workspace/workspace-git";

function makeWorkspace() {
  return mkdtempSync(join(tmpdir(), "vibe-work-version-control-"));
}

describe("workspace git service", () => {
  it("initializes a repo and writes managed gitignore rules", async () => {
    const root = makeWorkspace();
    const result = await ensureWorkspaceGitRepository({ workspacePath: root });

    expect(result.git.isRepo).toBe(true);
    expect(existsSync(join(root, ".git"))).toBe(true);
    expect(readFileSync(join(root, ".gitignore"), "utf8")).toContain(".agent-state/");
  });

  it("preserves existing gitignore content", async () => {
    const root = makeWorkspace();
    writeFileSync(join(root, ".gitignore"), "custom.log\n", "utf8");

    await ensureWorkspaceGitRepository({ workspacePath: root });

    const content = readFileSync(join(root, ".gitignore"), "utf8");
    expect(content).toContain("custom.log");
    expect(content).toContain(".agent-state/");
  });

  it("returns diff and log from sandbox git state", async () => {
    const root = makeWorkspace();
    execFileSync("git", ["init", "-b", "main"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: root });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: root });
    writeFileSync(join(root, "README.md"), "before\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: root });
    execFileSync("git", ["commit", "-m", "init"], { cwd: root });
    writeFileSync(join(root, "README.md"), "after\n", "utf8");

    const diff = await getWorkspaceGitDiff({ workspacePath: root, path: "README.md" });
    const log = await getWorkspaceGitLog({ workspacePath: root, limit: 5 });

    expect(diff.diff).toContain("-before");
    expect(diff.diff).toContain("+after");
    expect(log.commits[0].message).toBe("init");
  });

  it("writes remote metadata without secrets", async () => {
    const root = makeWorkspace();
    await writeGitRemoteState({
      workspacePath: root,
      remoteName: "origin",
      remoteUrl: "https://github.com/example/repo.git",
      credentialRef: "gitcred_123",
      credentialType: "pat",
      secretInjected: true
    });

    const state = readFileSync(join(root, ".agent-state", "git-remote.json"), "utf8");
    expect(state).toContain("gitcred_123");
    expect(state).not.toContain("ghp_");
    expect(state).not.toContain("password");
  });
});

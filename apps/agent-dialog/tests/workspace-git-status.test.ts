import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getWorkspaceGitStatus, parseGitStatusPorcelain } from "../src/workspace/workspace-git-status";
import { isWorkspaceObservablePath } from "../src/workspace/workspace-ignore";

describe("workspace git status", () => {
  it("parses porcelain status into stable file states", () => {
    const files = parseGitStatusPorcelain(" M src/App.tsx\u0000A  src/new.ts\u0000?? docs/notes.md\u0000 D old.txt\u0000");

    expect(files).toEqual([
      { path: "src/App.tsx", status: "modified", staged: false, unstaged: true },
      { path: "src/new.ts", status: "added", staged: true, unstaged: false },
      { path: "docs/notes.md", status: "untracked", staged: false, unstaged: true },
      { path: "old.txt", status: "deleted", staged: false, unstaged: true }
    ]);
  });

  it("filters hidden runtime and dependency paths", () => {
    expect(isWorkspaceObservablePath("src/App.tsx")).toBe(true);
    expect(isWorkspaceObservablePath(".git/config")).toBe(false);
    expect(isWorkspaceObservablePath(".agent-state/uploads/a.txt")).toBe(false);
    expect(isWorkspaceObservablePath("node_modules/pkg/index.js")).toBe(false);
    expect(isWorkspaceObservablePath("target/classes/App.class")).toBe(false);
  });

  it("returns repository metadata and changed files for a git workspace", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-git-status-"));
    execFileSync("git", ["init"], { cwd: workspace });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: workspace });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: workspace });
    writeFileSync(join(workspace, "README.md"), "# demo\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: workspace });
    execFileSync("git", ["commit", "-m", "init"], { cwd: workspace });
    writeFileSync(join(workspace, "README.md"), "# changed\n", "utf8");
    writeFileSync(join(workspace, "notes.md"), "notes\n", "utf8");

    const status = await getWorkspaceGitStatus({ workspacePath: workspace });

    expect(status.git.available).toBe(true);
    expect(status.git.isRepo).toBe(true);
    expect(status.git.clean).toBe(false);
    expect(status.files.map((file) => file.path)).toEqual(["README.md", "notes.md"]);
    expect(status.files.find((file) => file.path === "README.md")?.status).toBe("modified");
    expect(status.files.find((file) => file.path === "notes.md")?.status).toBe("untracked");
  });

  it("returns a non-repo status without throwing", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-non-git-"));
    const status = await getWorkspaceGitStatus({ workspacePath: workspace });

    expect(status.git).toMatchObject({
      available: true,
      isRepo: false,
      branch: null,
      head: null,
      clean: true
    });
    expect(status.files).toEqual([]);
  });
});

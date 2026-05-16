import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  createWorkspaceDirectory,
  createWorkspaceFile,
  deleteWorkspaceEntry,
  moveWorkspaceEntry,
  saveWorkspaceUpload,
  writeWorkspaceTextFile
} from "../src/workspace/workspace-file-mutations";

function createWorkspace() {
  const workspace = mkdtempSync(join(tmpdir(), "vibe-work-file-mutation-"));
  mkdirSync(join(workspace, "src"), { recursive: true });
  writeFileSync(join(workspace, "src", "App.tsx"), "export const App = () => null\n", "utf8");
  return workspace;
}

describe("workspace file mutations", () => {
  it("writes utf-8 text files inside the workspace", () => {
    const workspace = createWorkspace();
    const result = writeWorkspaceTextFile({
      workspacePath: workspace,
      path: "src/App.tsx",
      content: "export const App = () => <main />\n"
    });

    expect(result).toMatchObject({ path: "src/App.tsx", type: "file" });
    expect(readFileSync(join(workspace, "src", "App.tsx"), "utf8")).toContain("<main />");
  });

  it("creates files and directories without overwriting by default", () => {
    const workspace = createWorkspace();
    createWorkspaceDirectory({ workspacePath: workspace, path: "src/components" });
    createWorkspaceFile({ workspacePath: workspace, path: "src/components/Button.tsx", content: "export {}\n" });

    expect(existsSync(join(workspace, "src", "components", "Button.tsx"))).toBe(true);
    expect(() => createWorkspaceFile({ workspacePath: workspace, path: "src/components/Button.tsx", content: "" })).toThrow(
      "WORKSPACE_FILE_EXISTS"
    );
  });

  it("moves and deletes workspace entries", () => {
    const workspace = createWorkspace();
    moveWorkspaceEntry({ workspacePath: workspace, fromPath: "src/App.tsx", toPath: "src/Main.tsx" });
    expect(existsSync(join(workspace, "src", "Main.tsx"))).toBe(true);
    expect(existsSync(join(workspace, "src", "App.tsx"))).toBe(false);

    deleteWorkspaceEntry({ workspacePath: workspace, path: "src/Main.tsx" });
    expect(existsSync(join(workspace, "src", "Main.tsx"))).toBe(false);
  });

  it("saves uploaded files with sanitized names", () => {
    const workspace = createWorkspace();
    const result = saveWorkspaceUpload({
      workspacePath: workspace,
      directory: "src",
      fileName: "../notes.md",
      bytes: Buffer.from("# Notes\n")
    });

    expect(result).toMatchObject({ path: "src/notes.md", type: "file" });
    expect(readFileSync(join(workspace, "src", "notes.md"), "utf8")).toBe("# Notes\n");
  });

  it("rejects traversal and .git paths", () => {
    const workspace = createWorkspace();
    expect(() => writeWorkspaceTextFile({ workspacePath: workspace, path: "../secret.txt", content: "x" })).toThrow(
      "INVALID_FILE_PATH"
    );
    expect(() =>
      writeWorkspaceTextFile({ workspacePath: workspace, path: ".git/config", content: "x", includeHidden: true })
    ).toThrow("INVALID_FILE_PATH");
  });

  it("rejects web mutations inside protected runtime directories", () => {
    const workspace = createWorkspace();
    mkdirSync(join(workspace, ".agent-state"), { recursive: true });
    mkdirSync(join(workspace, ".skills", "demo"), { recursive: true });
    writeFileSync(join(workspace, ".agent-state", "session.json"), "{}", "utf8");
    writeFileSync(join(workspace, ".skills", "demo", "SKILL.md"), "# Demo\n", "utf8");

    expect(() =>
      writeWorkspaceTextFile({
        workspacePath: workspace,
        path: ".agent-state/session.json",
        content: "{}",
        includeHidden: true
      })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      createWorkspaceFile({
        workspacePath: workspace,
        path: ".skills/demo/notes.md",
        content: "",
        includeHidden: true
      })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      createWorkspaceDirectory({ workspacePath: workspace, path: ".skills/new-skill", includeHidden: true })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      moveWorkspaceEntry({
        workspacePath: workspace,
        fromPath: ".skills/demo/SKILL.md",
        toPath: "SKILL.md",
        includeHidden: true
      })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      moveWorkspaceEntry({
        workspacePath: workspace,
        fromPath: "src/App.tsx",
        toPath: ".agent-state/App.tsx",
        includeHidden: true
      })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      deleteWorkspaceEntry({ workspacePath: workspace, path: ".skills/demo/SKILL.md", includeHidden: true })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
    expect(() =>
      saveWorkspaceUpload({
        workspacePath: workspace,
        directory: ".skills/demo",
        fileName: "upload.md",
        bytes: Buffer.from("# Upload\n"),
        includeHidden: true
      })
    ).toThrow("WORKSPACE_WEB_MUTATION_FORBIDDEN");
  });
});

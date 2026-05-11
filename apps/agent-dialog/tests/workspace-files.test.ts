import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listWorkspaceFiles, readWorkspaceFile } from "../src/workspace/workspace-files";

describe("workspace files", () => {
  it("lists and reads files inside workspace", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    mkdirSync(join(workspace, "src"), { recursive: true });
    writeFileSync(join(workspace, "src", "App.tsx"), "export function App() { return null }\n", "utf8");
    mkdirSync(join(workspace, "node_modules"), { recursive: true });
    writeFileSync(join(workspace, "node_modules", "hidden.js"), "hidden", "utf8");
    mkdirSync(join(workspace, ".agent-state", "uploads"), { recursive: true });
    writeFileSync(join(workspace, ".agent-state", "uploads", "hidden.md"), "hidden", "utf8");
    mkdirSync(join(workspace, "target"), { recursive: true });
    writeFileSync(join(workspace, "target", "App.class"), "hidden", "utf8");

    const files = listWorkspaceFiles({ workspacePath: workspace });
    expect(files.entries.map((entry) => entry.path)).toContain("src/App.tsx");
    expect(files.entries.map((entry) => entry.path)).not.toContain("node_modules/hidden.js");
    expect(files.entries.map((entry) => entry.path)).not.toContain(".agent-state/uploads/hidden.md");
    expect(files.entries.map((entry) => entry.path)).not.toContain("target/App.class");

    const read = readWorkspaceFile({ workspacePath: workspace, path: "src/App.tsx" });
    expect(read.content).toContain("export function App");
    expect(read.truncated).toBe(false);
  });

  it("rejects path traversal", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    expect(() => readWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).toThrow("INVALID_FILE_PATH");
  });
});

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

  it("includes hidden workspace files and .agent-state when requested", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    mkdirSync(join(workspace, "src"), { recursive: true });
    writeFileSync(join(workspace, "src", "App.tsx"), "export function App() { return null }\n", "utf8");
    mkdirSync(join(workspace, ".agent-state", "uploads"), { recursive: true });
    writeFileSync(join(workspace, ".agent-state", "uploads", "note.md"), "runtime note\n", "utf8");
    mkdirSync(join(workspace, ".agent-state", "plugins", ".git"), { recursive: true });
    writeFileSync(join(workspace, ".agent-state", "plugins", ".git", "HEAD"), "ref: refs/heads/main\n", "utf8");
    mkdirSync(join(workspace, ".vscode"), { recursive: true });
    writeFileSync(join(workspace, ".vscode", "settings.json"), "{}", "utf8");
    writeFileSync(join(workspace, ".env"), "TOKEN=demo\n", "utf8");
    mkdirSync(join(workspace, ".git"), { recursive: true });
    writeFileSync(join(workspace, ".git", "HEAD"), "ref: refs/heads/main\n", "utf8");
    mkdirSync(join(workspace, "node_modules"), { recursive: true });
    writeFileSync(join(workspace, "node_modules", "package.js"), "hidden", "utf8");

    const files = listWorkspaceFiles({ workspacePath: workspace, includeHidden: true });
    const paths = files.entries.map((entry) => entry.path);
    expect(paths).toContain(".agent-state");
    expect(paths).toContain(".agent-state/uploads/note.md");
    expect(paths).toContain(".vscode/settings.json");
    expect(paths).toContain(".env");
    expect(paths).toContain("src/App.tsx");
    expect(paths).not.toContain(".git/HEAD");
    expect(paths).not.toContain(".agent-state/plugins/.git/HEAD");
    expect(paths).not.toContain("node_modules/package.js");
    expect(paths.indexOf("src")).toBeLessThan(paths.indexOf(".agent-state"));

    const read = readWorkspaceFile({
      workspacePath: workspace,
      path: ".agent-state/uploads/note.md",
      includeHidden: true
    });
    expect(read.content).toContain("runtime note");
    expect(() =>
      readWorkspaceFile({
        workspacePath: workspace,
        path: ".agent-state/uploads/note.md"
      })
    ).toThrow("INVALID_FILE_PATH");
  });

  it("prioritizes regular files before large hidden directories when limiting entries", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    mkdirSync(join(workspace, "src"), { recursive: true });
    writeFileSync(join(workspace, "README.md"), "# Visible\n", "utf8");
    writeFileSync(join(workspace, "src", "App.tsx"), "export function App() { return null }\n", "utf8");
    mkdirSync(join(workspace, ".agent-state", "logs"), { recursive: true });
    for (let index = 0; index < 20; index += 1) {
      writeFileSync(join(workspace, ".agent-state", "logs", `${index}.log`), "hidden\n", "utf8");
    }

    const files = listWorkspaceFiles({ workspacePath: workspace, includeHidden: true, maxEntries: 5 });
    const paths = files.entries.map((entry) => entry.path);
    expect(paths).toContain("README.md");
    expect(paths).toContain("src");
    expect(paths).toContain("src/App.tsx");
    expect(paths.indexOf("README.md")).toBeLessThan(paths.indexOf(".agent-state"));
  });

  it("keeps shallow hidden state files before deep hidden runtime caches", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    writeFileSync(join(workspace, "README.md"), "# Visible\n", "utf8");
    mkdirSync(join(workspace, ".agent-state", "codex", ".tmp", "plugins"), { recursive: true });
    mkdirSync(join(workspace, ".agent-state", "runtime-configs"), { recursive: true });
    mkdirSync(join(workspace, ".agent-state", "yep"), { recursive: true });
    writeFileSync(join(workspace, ".agent-state", "codex", "auth.json"), "{}", "utf8");
    writeFileSync(join(workspace, ".agent-state", "runtime-configs", "index.json"), "{}", "utf8");
    writeFileSync(join(workspace, ".agent-state", "session.json"), "{}", "utf8");
    for (let index = 0; index < 50; index += 1) {
      mkdirSync(join(workspace, ".agent-state", "codex", ".tmp", "plugins", `plugin-${index}`), { recursive: true });
      writeFileSync(join(workspace, ".agent-state", "codex", ".tmp", "plugins", `plugin-${index}`, "plugin.json"), "{}", "utf8");
    }

    const files = listWorkspaceFiles({ workspacePath: workspace, includeHidden: true, maxEntries: 12 });
    const paths = files.entries.map((entry) => entry.path);
    expect(paths).toContain(".agent-state/session.json");
    expect(paths).toContain(".agent-state/runtime-configs");
    expect(paths).toContain(".agent-state/codex/auth.json");
    expect(paths).not.toContain(".agent-state/codex/.tmp/plugins/plugin-0/plugin.json");
    expect(paths.indexOf(".agent-state/session.json")).toBeLessThan(
      paths.indexOf(".agent-state/codex/.tmp/plugins")
    );
  });

  it("rejects path traversal", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vibe-work-workspace-"));
    expect(() => readWorkspaceFile({ workspacePath: workspace, path: "../secret.txt" })).toThrow("INVALID_FILE_PATH");
  });
});

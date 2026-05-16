import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WorkspaceObservationStore } from "../src/workspace/workspace-observation";

describe("workspace observation store", () => {
  it("detects created, updated, and deleted files while ignoring runtime paths", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-"));
    const workspacePath = join(root, "workspace");
    const stateRoot = join(root, ".agent-state");
    mkdirSync(join(workspacePath, "src"), { recursive: true });
    mkdirSync(join(workspacePath, ".agent-state"), { recursive: true });
    writeFileSync(join(workspacePath, "src", "App.tsx"), "one\n", "utf8");
    writeFileSync(join(workspacePath, ".agent-state", "hidden.json"), "hidden\n", "utf8");

    const store = new WorkspaceObservationStore({ workspacePath, stateRoot });
    expect(store.refreshSnapshot()).toEqual([]);

    writeFileSync(join(workspacePath, "src", "App.tsx"), "two\n", "utf8");
    writeFileSync(join(workspacePath, "src", "New.tsx"), "new\n", "utf8");
    const changes = store.refreshSnapshot();

    expect(changes.map((change) => [change.path, change.changeType])).toEqual([
      ["src/App.tsx", "updated"],
      ["src/New.tsx", "created"]
    ]);

    unlinkSync(join(workspacePath, "src", "New.tsx"));
    expect(store.refreshSnapshot().map((change) => [change.path, change.changeType])).toEqual([["src/New.tsx", "deleted"]]);
  });

  it("persists and restores recent changes", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-persist-"));
    const workspacePath = join(root, "workspace");
    const stateRoot = join(root, ".agent-state");
    mkdirSync(workspacePath, { recursive: true });

    const first = new WorkspaceObservationStore({ workspacePath, stateRoot });
    first.recordFileChange({ path: "src/App.tsx", changeType: "updated", source: "provider" });

    const second = new WorkspaceObservationStore({ workspacePath, stateRoot });
    expect(second.listChanges().changes).toEqual([
      expect.objectContaining({
        path: "src/App.tsx",
        changeType: "updated",
        source: "provider"
      })
    ]);
    expect(existsSync(join(stateRoot, "workspace-observation.json"))).toBe(true);
  });

  it("deduplicates by path and keeps the latest change", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-dedupe-"));
    const store = new WorkspaceObservationStore({
      workspacePath: join(root, "workspace"),
      stateRoot: join(root, ".agent-state")
    });

    store.recordFileChange({ path: "src/App.tsx", changeType: "created", source: "observer" });
    store.recordFileChange({ path: "src/App.tsx", changeType: "updated", source: "git_status", gitStatus: "modified" });

    expect(store.listChanges().changes).toHaveLength(1);
    expect(store.listChanges().changes[0]).toMatchObject({
      path: "src/App.tsx",
      changeType: "updated",
      source: "git_status",
      gitStatus: "modified"
    });
  });

  it("ignores corrupted persisted state", () => {
    const root = mkdtempSync(join(tmpdir(), "vibe-work-observe-corrupt-"));
    const stateRoot = join(root, ".agent-state");
    mkdirSync(stateRoot, { recursive: true });
    writeFileSync(join(stateRoot, "workspace-observation.json"), "{bad json", "utf8");

    const store = new WorkspaceObservationStore({ workspacePath: join(root, "workspace"), stateRoot });
    expect(store.listChanges().changes).toEqual([]);
    expect(readFileSync(join(stateRoot, "workspace-observation.json"), "utf8")).toContain("{bad json");
  });
});

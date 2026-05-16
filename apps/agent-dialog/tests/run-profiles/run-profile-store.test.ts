import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RunProfileStore } from "../../src/run-profiles/run-profile-store";
import type { RunProfileIndex } from "../../src/run-profiles/run-profile-types";

const profile: RunProfileIndex["profiles"][number] = {
  profileId: "web",
  name: "Web 前端",
  type: "frontend",
  cwd: "apps/web",
  primaryPreview: true,
  runtimeRequirements: {
    node: "20",
    packageManager: "pnpm",
    java: null,
    python: null,
    go: null,
    systemPackages: []
  },
  installCommand: "pnpm install",
  buildCommand: "pnpm build",
  startCommand: "pnpm dev --host 0.0.0.0 --port 3000",
  envFilePaths: [".env.local"],
  env: [],
  ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
  healthCheck: {
    type: "http",
    url: "http://127.0.0.1:3000/",
    expectedStatus: 200,
    intervalSeconds: 10,
    failureThreshold: 3
  },
  dependencies: [],
  runMode: "manual",
  autoRestart: false,
  watchChanges: false,
  watchScopes: ["apps/web"],
  watchDebounceSeconds: 2,
  changeRedeployPolicy: "ask_validate",
  maxRestartAttempts: 3,
  failureAction: "ask_ai_repair",
  aiRepairPolicy: "code_and_config",
  logRetentionLines: 1000
};

describe("RunProfileStore", () => {
  it("writes and reads run profile index under .agent-state/run-profiles", async () => {
    const root = await mkdtemp(join(tmpdir(), "run-profile-store-"));
    try {
      const store = new RunProfileStore(join(root, ".agent-state"));

      const saved = await store.saveIndex({
        schemaVersion: 1,
        generatedBy: "vibe-work-workspace-preview",
        updatedAt: "2026-05-15T00:00:00.000Z",
        profiles: [profile]
      });

      expect(saved.profiles).toHaveLength(1);
      expect(saved.profiles[0]?.profileId).toBe("web");

      const persisted = await readFile(join(root, ".agent-state", "run-profiles", "index.json"), "utf8");
      expect(persisted).toContain("vibe-work-workspace-preview");

      const listed = await store.getIndex();
      expect(listed.profiles[0]).toMatchObject({
        profileId: "web",
        name: "Web 前端",
        startCommand: "pnpm dev --host 0.0.0.0 --port 3000"
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stores runtime state separately from editable run profiles", async () => {
    const root = await mkdtemp(join(tmpdir(), "run-profile-runtime-"));
    try {
      const store = new RunProfileStore(join(root, ".agent-state"));

      await store.upsertRuntimeState("web", {
        profileId: "web",
        status: "running",
        pid: 123,
        startedAt: "2026-05-15T00:00:00.000Z",
        updatedAt: "2026-05-15T00:00:01.000Z",
        url: "http://127.0.0.1:3000/",
        logs: ["ready"]
      });

      const state = await store.getRuntimeState();
      expect(state.profiles.web).toMatchObject({
        status: "running",
        pid: 123,
        url: "http://127.0.0.1:3000/"
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("handles concurrent runtime state writes without sharing one temp file", async () => {
    const root = await mkdtemp(join(tmpdir(), "run-profile-runtime-concurrent-"));
    try {
      const store = new RunProfileStore(join(root, ".agent-state"));

      await expect(Promise.all(
        Array.from({ length: 30 }, (_, index) =>
          store.upsertRuntimeState("web", {
            profileId: "web",
            status: "running",
            pid: 123,
            startedAt: "2026-05-15T00:00:00.000Z",
            updatedAt: `2026-05-15T00:00:${String(index).padStart(2, "0")}.000Z`,
            url: "http://127.0.0.1:3000/",
            logs: [`line-${index}`]
          })
        )
      )).resolves.toHaveLength(30);

      const persisted = await readFile(join(root, ".agent-state", "run-profiles", "runtime-state.json"), "utf8");
      expect(() => JSON.parse(persisted)).not.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RuntimeConfigStore } from "../src/runtime-config/runtime-config-store";

describe("RuntimeConfigStore", () => {
  it("writes safe runtime config and index entry", async () => {
    const root = await mkdtemp(join(tmpdir(), "runtime-config-safe-"));
    try {
      const store = new RuntimeConfigStore(join(root, ".agent-state"));

      await store.upsert({
        configType: "git.remote",
        configData: {
          configKey: "origin",
          remoteName: "origin",
          remoteUrl: "https://github.com/example/repo.git"
        },
        restorePolicy: "sandbox_local",
        sync: { status: "unsynced" }
      });

      const configs = await store.list();
      expect(configs).toHaveLength(1);
      expect(configs[0]?.configData.configKey).toBe("origin");
      expect(configs[0]?.sync.status).toBe("unsynced");

      const safeFile = await readFile(
        join(root, ".agent-state", "runtime-configs", "safe", "git.remote.origin.json"),
        "utf8"
      );
      expect(safeFile).toContain("https://github.com/example/repo.git");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("stores plaintext secret configs under runtime-configs/secrets", async () => {
    const root = await mkdtemp(join(tmpdir(), "runtime-config-secret-"));
    try {
      const store = new RuntimeConfigStore(join(root, ".agent-state"));

      await store.upsert({
        configType: "git.credential",
        configData: {
          configKey: "origin",
          credentialType: "pat",
          secret: "ghp_plaintext_secret",
          secretHint: "****cret"
        },
        restorePolicy: "sandbox_local",
        sync: { status: "unsynced" }
      });

      const secretFile = await readFile(
        join(root, ".agent-state", "runtime-configs", "secrets", "git.credential.origin.json"),
        "utf8"
      );
      expect(secretFile).toContain("ghp_plaintext_secret");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

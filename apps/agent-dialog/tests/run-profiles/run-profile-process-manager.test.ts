import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RunProfileProcessManager } from "../../src/run-profiles/run-profile-process-manager";

describe("RunProfileProcessManager", () => {
  it("starts a profile command, captures logs, and stops it", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-process-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const manager = new RunProfileProcessManager();

    try {
      const started = await manager.start({
        sessionId: "session_process",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e "console.log('ready'); setInterval(() => {}, 1000)"`,
          ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "command", command: "true" },
          runMode: "manual"
        }
      });

      expect(started.status).toBe("running");
      expect(started.pid).toEqual(expect.any(Number));

      await new Promise((resolve) => setTimeout(resolve, 150));
      const snapshot = manager.getState("session_process", "web");
      expect(snapshot?.logs.join("\n")).toContain("ready");

      const stopped = await manager.stop("session_process", "web");
      expect(stopped.status).toBe("stopped");
    } finally {
      await manager.stop("session_process", "web").catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });

  it("stops child processes without relying on ps or pkill", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-process-group-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const workerPath = join(workspacePath, "worker.cjs");
    const ticksPath = join(workspacePath, "ticks.log");
    const manager = new RunProfileProcessManager();

    try {
      await writeFile(workerPath, `
const { appendFileSync } = require("node:fs");
setInterval(() => appendFileSync(${JSON.stringify(ticksPath)}, "."), 50);
`, "utf8");

      const started = await manager.start({
        sessionId: "session_process_group",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e 'const { spawn } = require("node:child_process"); spawn(${JSON.stringify(process.execPath)}, [${JSON.stringify(workerPath)}], { stdio: "ignore" }); console.log("ready"); setInterval(() => {}, 1000)'`,
          ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "command", command: "true" },
          runMode: "manual"
        }
      });

      expect(started.status).toBe("running");
      await waitForFileGrowth(ticksPath);

      const beforeStop = await fileLength(ticksPath);
      await manager.stop("session_process_group", "web");
      await new Promise((resolve) => setTimeout(resolve, 250));
      const afterStop = await fileLength(ticksPath);
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(await fileLength(ticksPath)).toBe(afterStop);
      expect(afterStop).toBeGreaterThanOrEqual(beforeStop);
    } finally {
      await manager.stop("session_process_group", "web").catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });
});

async function waitForFileGrowth(path: string): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 1500) {
    if ((await fileLength(path)) > 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("worker did not write ticks");
}

async function fileLength(path: string): Promise<number> {
  try {
    return (await readFile(path, "utf8")).length;
  } catch {
    return 0;
  }
}

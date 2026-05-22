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

  it("keeps a profile starting until the HTTP health check succeeds", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-health-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const manager = new RunProfileProcessManager();
    const port = 38123;

    try {
      const started = await manager.start({
        sessionId: "session_health",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "api",
          name: "API",
          type: "backend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e "const http = require('node:http'); setTimeout(() => http.createServer((req, res) => res.end('ok')).listen(${port}, '127.0.0.1'), 250); setInterval(() => {}, 1000)"`,
          ports: [{ containerPort: port, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "http", url: `http://127.0.0.1:${port}/`, expectedStatus: 200, intervalSeconds: 1, failureThreshold: 5 },
          runMode: "manual"
        }
      });

      expect(started.status).toBe("starting");

      const running = await waitForProfileStatus(manager, "session_health", "api", "running");
      expect(running.url).toBe(`http://127.0.0.1:${port}/`);
    } finally {
      await manager.stop("session_health", "api").catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });

  it("recovers a health-failed live process when the delayed HTTP health check succeeds", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-health-recover-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const manager = new RunProfileProcessManager();
    const port = 38124;

    try {
      await manager.start({
        sessionId: "session_health_recover",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "api",
          name: "API",
          type: "backend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e "const http = require('node:http'); setTimeout(() => http.createServer((req, res) => res.end('ok')).listen(${port}, '127.0.0.1'), 900); setInterval(() => {}, 1000)"`,
          ports: [{ containerPort: port, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "http", url: `http://127.0.0.1:${port}/`, expectedStatus: 200, intervalSeconds: 1, failureThreshold: 1 },
          runMode: "manual"
        }
      });

      await waitForProfileStatus(manager, "session_health_recover", "api", "failed");
      const running = await waitForProfileStatus(manager, "session_health_recover", "api", "running", 3500);
      expect(running.error).toBeNull();
    } finally {
      await manager.stop("session_health_recover", "api").catch(() => undefined);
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

  it("kills a process group when the profile process ignores SIGTERM", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-sigkill-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const ticksPath = join(workspacePath, "term-ignore-ticks.log");
    const manager = new RunProfileProcessManager({ stopGraceMs: 100 });

    try {
      await manager.start({
        sessionId: "session_sigkill",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "worker",
          name: "Worker",
          type: "worker",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e 'const { appendFileSync } = require("node:fs"); process.on("SIGTERM", () => {}); setInterval(() => appendFileSync(${JSON.stringify(ticksPath)}, "."), 40)'`,
          ports: [{ containerPort: 3000, protocol: "tcp", preview: false, path: "/" }],
          healthCheck: { type: "command", command: "true" },
          runMode: "manual"
        }
      });

      await waitForFileGrowth(ticksPath);
      await manager.stop("session_sigkill", "worker");
      const afterStop = await fileLength(ticksPath);
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(await fileLength(ticksPath)).toBe(afterStop);
    } finally {
      await manager.stop("session_sigkill", "worker").catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });

  it("stops a persisted process group after the manager loses its in-memory handle", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-persisted-stop-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const ticksPath = join(workspacePath, "persisted-ticks.log");
    const firstManager = new RunProfileProcessManager();
    const restartedManager = new RunProfileProcessManager({ stopGraceMs: 100 });

    try {
      const started = await firstManager.start({
        sessionId: "session_restarted_manager",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e 'const { appendFileSync } = require("node:fs"); setInterval(() => appendFileSync(${JSON.stringify(ticksPath)}, "."), 40)'`,
          ports: [{ containerPort: 3000, protocol: "tcp", preview: false, path: "/" }],
          healthCheck: { type: "command", command: "true" },
          runMode: "manual"
        }
      });

      expect(started.status).toBe("running");
      await waitForFileGrowth(ticksPath);

      const beforeStop = await fileLength(ticksPath);
      const stopped = await restartedManager.stop("session_restarted_manager", "web", { stateRoot });
      expect(stopped.status).toBe("stopped");
      expect(stopped.pid).toBe(started.pid);

      await new Promise((resolve) => setTimeout(resolve, 250));
      const afterStop = await fileLength(ticksPath);
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(await fileLength(ticksPath)).toBe(afterStop);
      expect(afterStop).toBeGreaterThanOrEqual(beforeStop);
    } finally {
      await firstManager.stop("session_restarted_manager", "web").catch(() => undefined);
      await restartedManager.stop("session_restarted_manager", "web", { stateRoot }).catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });

  it("stops a persisted failed process when the process group is still alive", async () => {
    const workspacePath = await mkdtemp(join(tmpdir(), "run-profile-failed-stop-"));
    const stateRoot = join(workspacePath, ".agent-state");
    const ticksPath = join(workspacePath, "failed-ticks.log");
    const firstManager = new RunProfileProcessManager();
    const restartedManager = new RunProfileProcessManager({ stopGraceMs: 100 });

    try {
      const started = await firstManager.start({
        sessionId: "session_failed_stop",
        workspacePath,
        stateRoot,
        profile: {
          profileId: "api",
          name: "API",
          type: "backend",
          cwd: ".",
          startCommand: `${JSON.stringify(process.execPath)} -e 'const { appendFileSync } = require("node:fs"); setInterval(() => appendFileSync(${JSON.stringify(ticksPath)}, "."), 40)'`,
          ports: [{ containerPort: 39999, protocol: "http", preview: true, path: "/" }],
          healthCheck: { type: "http", url: "http://127.0.0.1:39999/", expectedStatus: 200, intervalSeconds: 1, failureThreshold: 1 },
          runMode: "manual"
        }
      });

      expect(started.pid).toEqual(expect.any(Number));
      await waitForProfileStatus(firstManager, "session_failed_stop", "api", "failed");
      await waitForFileGrowth(ticksPath);

      const beforeStop = await fileLength(ticksPath);
      const stopped = await restartedManager.stop("session_failed_stop", "api", { stateRoot });
      expect(stopped.status).toBe("stopped");

      await new Promise((resolve) => setTimeout(resolve, 250));
      const afterStop = await fileLength(ticksPath);
      await new Promise((resolve) => setTimeout(resolve, 250));

      expect(await fileLength(ticksPath)).toBe(afterStop);
      expect(afterStop).toBeGreaterThanOrEqual(beforeStop);
    } finally {
      await firstManager.stop("session_failed_stop", "api").catch(() => undefined);
      await restartedManager.stop("session_failed_stop", "api", { stateRoot }).catch(() => undefined);
      await rm(workspacePath, { recursive: true, force: true });
    }
  });
});

async function waitForProfileStatus(
  manager: RunProfileProcessManager,
  sessionId: string,
  profileId: string,
  status: "starting" | "running" | "stopped" | "failed",
  timeoutMs = 2500
) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const state = manager.getState(sessionId, profileId);
    if (state?.status === status) {
      return state;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`profile did not reach ${status}`);
}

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

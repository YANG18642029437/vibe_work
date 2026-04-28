import assert from "node:assert/strict";
import { test } from "node:test";
import type { AppConfig } from "./config.js";
import { AppError } from "./errors.js";
import { K8sSandboxManager } from "./k8s.js";
import type { SandboxRecord } from "./types.js";

const testConfig: AppConfig = {
  host: "127.0.0.1",
  port: 8337,
  namespace: "vibe-work-test",
  runtimePort: 8080,
  defaultRuntimeImage: "runtime:local",
  sandboxReadyTimeoutMs: 1,
  sandboxPollIntervalMs: 1,
  defaultExecTimeoutMs: 1000,
  maxLogsLimit: 20,
  defaultTTLSeconds: 60,
  sandboxGcIntervalMs: 0
};

test("createSandbox cleans up created resources when readiness fails", async () => {
  const manager = new K8sSandboxManager(testConfig);
  const deleted: SandboxRecord[] = [];

  const managerInternals = manager as unknown as {
    ensureNamespaceExists(): Promise<void>;
    callApi<T>(methodName: string, structuredArgs: Record<string, unknown>, legacyArgs: unknown[]): Promise<T>;
    waitRuntimeReady(record: SandboxRecord): Promise<void>;
    deleteSandbox(record: SandboxRecord): Promise<void>;
  };

  managerInternals.ensureNamespaceExists = async () => {};
  managerInternals.callApi = async <T>() => ({} as T);
  managerInternals.waitRuntimeReady = async () => {
    throw new AppError("SANDBOX_READY_TIMEOUT", "runtime-agent readiness timeout", 504);
  };
  managerInternals.deleteSandbox = async (record) => {
    deleted.push(record);
  };

  await assert.rejects(
    () => manager.createSandbox("runtime:local", 1),
    (error) => error instanceof AppError && error.code === "SANDBOX_READY_TIMEOUT"
  );

  assert.equal(deleted.length, 1);
  assert.equal(deleted[0]?.image, "runtime:local");
  assert.equal(deleted[0]?.ttlSeconds, 1);
});

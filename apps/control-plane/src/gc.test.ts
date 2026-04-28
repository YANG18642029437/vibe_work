import assert from "node:assert/strict";
import { test } from "node:test";
import { isSandboxExpired, runSandboxGarbageCollection } from "./gc.js";
import { SandboxStore } from "./sandbox-store.js";
import type { SandboxRecord } from "./types.js";

const makeRecord = (overrides: Partial<SandboxRecord> = {}): SandboxRecord => ({
  sandboxId: "sandbox-a",
  podName: "sandbox-a",
  serviceName: "sandbox-a",
  namespace: "vibe-work",
  image: "runtime:local",
  createdAt: "2026-04-28T00:00:00.000Z",
  ttlSeconds: 60,
  ...overrides
});

test("isSandboxExpired returns false before ttl deadline", () => {
  const record = makeRecord();
  assert.equal(isSandboxExpired(record, new Date("2026-04-28T00:00:59.000Z")), false);
});

test("isSandboxExpired returns true at ttl deadline", () => {
  const record = makeRecord();
  assert.equal(isSandboxExpired(record, new Date("2026-04-28T00:01:00.000Z")), true);
});

test("runSandboxGarbageCollection deletes only expired sandboxes", async () => {
  const store = new SandboxStore();
  const active = makeRecord({ sandboxId: "active", createdAt: "2026-04-28T00:01:00.000Z" });
  const expired = makeRecord({ sandboxId: "expired", createdAt: "2026-04-28T00:00:00.000Z" });
  const deleted: string[] = [];

  store.save(active);
  store.save(expired);

  const result = await runSandboxGarbageCollection({
    store,
    sandboxManager: {
      async deleteSandbox(record) {
        deleted.push(record.sandboxId);
      }
    },
    now: () => new Date("2026-04-28T00:01:01.000Z")
  });

  assert.deepEqual(deleted, ["expired"]);
  assert.equal(store.get("active"), active);
  assert.equal(store.get("expired"), undefined);
  assert.deepEqual(result, { scanned: 2, expired: 1, deleted: 1, failed: 0 });
});

test("runSandboxGarbageCollection keeps failed deletes for retry", async () => {
  const store = new SandboxStore();
  const expired = makeRecord({ sandboxId: "expired" });
  store.save(expired);

  const result = await runSandboxGarbageCollection({
    store,
    sandboxManager: {
      async deleteSandbox() {
        throw new Error("k8s unavailable");
      }
    },
    now: () => new Date("2026-04-28T00:02:00.000Z")
  });

  assert.equal(store.get("expired"), expired);
  assert.deepEqual(result, { scanned: 1, expired: 1, deleted: 0, failed: 1 });
});

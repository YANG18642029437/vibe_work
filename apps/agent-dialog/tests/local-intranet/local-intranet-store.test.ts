import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LocalIntranetStore } from "../../src/local-intranet/local-intranet-store";

describe("LocalIntranetStore", () => {
  it("persists config and appends request summaries", async () => {
    const stateRoot = await mkdtemp(join(tmpdir(), "local-intranet-store-"));
    const store = new LocalIntranetStore(stateRoot);

    await store.saveConfig({
      schemaVersion: 1,
      enabled: true,
      allowlist: [{
        id: "orders",
        protocol: "https",
        host: "dev-api.internal",
        port: 443,
        pathPrefix: "/api/orders",
        methods: ["GET"]
      }]
    });
    await store.appendRequestLog({
      requestId: "req_1",
      time: "2026-05-21T00:00:00.000Z",
      method: "GET",
      url: "https://dev-api.internal/api/orders/1",
      status: 200,
      durationMs: 12,
      source: "web-test"
    });

    await expect(store.readConfig()).resolves.toMatchObject({ enabled: true, allowlist: [{ id: "orders" }] });
    await expect(store.listRequestLogs()).resolves.toHaveLength(1);
    await expect(readFile(join(stateRoot, "local-intranet", "requests.jsonl"), "utf8")).resolves.toContain("req_1");
  });
});

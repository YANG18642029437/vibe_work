import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { runHttpRequest } from "../src/http-runner";

let server: ReturnType<typeof createServer> | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

describe("runHttpRequest", () => {
  it("executes local HTTP requests and returns base64 body", async () => {
    server = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ path: req.url }));
    });
    await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing test port");

    const response = await runHttpRequest({
      requestId: "req_1",
      method: "GET",
      url: `http://127.0.0.1:${address.port}/health`,
      timeoutMs: 1000
    });

    expect(response.status).toBe(200);
    expect(Buffer.from(response.bodyBase64 ?? "", "base64").toString("utf8")).toContain("/health");
    expect(response.durationMs).toBeGreaterThanOrEqual(0);
  });
});

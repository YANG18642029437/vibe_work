import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("provider routes", () => {
  it("returns provider catalog", async () => {
    const app = await buildServer({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [
          { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" }
        ]
      }
    });

    const response = await app.inject({
      method: "GET",
      url: "/v1/providers"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      providers: [
        {
          id: "codex",
          models: [{ id: "gpt-5.5", label: "GPT-5.5" }]
        },
        { id: "claude" },
        { id: "fake" }
      ]
    });
    await app.close();
  });
});

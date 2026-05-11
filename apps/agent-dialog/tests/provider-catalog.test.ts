import { describe, expect, it } from "vitest";
import { buildProviderCatalog } from "../src/providers/provider-catalog";

describe("provider catalog", () => {
  it("returns codex, claude, and fake providers with capabilities", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: false,
        timeoutMs: 60_000,
        models: []
      }
    });

    expect(catalog.providers.map((provider) => provider.id)).toEqual(["codex", "claude", "fake"]);
    expect(catalog.providers.find((provider) => provider.id === "codex")).toMatchObject({
      displayName: "Codex",
      defaultRunnerMode: "codex_app_server",
      capabilities: {
        approval: true,
        interrupt: true,
        thinking: true,
        dynamicModel: true,
        slashCommands: false,
        attachments: false
      }
    });
    expect(catalog.providers.find((provider) => provider.id === "fake")).toMatchObject({
      installed: true,
      authenticated: true,
      enabled: true,
      defaultModel: "default"
    });
  });

  it("uses gateway models per provider and runner mode", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [
          { id: "gpt-5.5", label: "GPT-5.5", provider: "codex", runnerMode: "codex_app_server" },
          { id: "kimi-k2", provider: "codex", runnerMode: "codex_app_server" },
          { id: "claude-sonnet", provider: "claude", runnerMode: "claude_sdk" }
        ],
        anthropicAuthToken: "anthropic-secret",
        anthropicBaseUrl: "http://127.0.0.1:31317"
      }
    });

    expect(catalog.providers.find((provider) => provider.id === "codex")?.models.map((model) => model.id))
      .toEqual(["gpt-5.5", "kimi-k2"]);
    expect(catalog.providers.find((provider) => provider.id === "claude")?.models.map((model) => model.id))
      .toEqual(["claude-sonnet"]);
  });

  it("does not leak gateway secrets", () => {
    const catalog = buildProviderCatalog({
      gateway: {
        enabled: true,
        baseUrl: "http://127.0.0.1:31317",
        apiKey: "secret-value",
        timeoutMs: 60_000,
        models: [],
        anthropicAuthToken: "anthropic-secret"
      }
    });

    expect(JSON.stringify(catalog)).not.toContain("secret-value");
    expect(JSON.stringify(catalog)).not.toContain("anthropic-secret");
  });
});

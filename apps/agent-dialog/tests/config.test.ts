import { afterEach, describe, expect, it } from "vitest";
import { deriveProviderEnv, loadConfig, summarizeGatewayConfig } from "../src/config";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.VIBE_WORK_LLM_GATEWAY_ENABLED;
  delete process.env.VIBE_WORK_LLM_GATEWAY_BASE_URL;
  delete process.env.VIBE_WORK_LLM_GATEWAY_API_KEY;
  delete process.env.VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS;
  delete process.env.VIBE_WORK_LLM_GATEWAY_MODELS_JSON;
  delete process.env.VIBE_WORK_ANTHROPIC_BASE_URL;
  delete process.env.VIBE_WORK_ANTHROPIC_AUTH_TOKEN;
  delete process.env.VIBE_WORK_ANTHROPIC_DEFAULT_MODEL;
  delete process.env.AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS;
});

describe("loadConfig", () => {
  it("loads default config when gateway is disabled", () => {
    delete process.env.VIBE_WORK_LLM_GATEWAY_ENABLED;

    const config = loadConfig();

    expect(config.gateway.enabled).toBe(false);
    expect(config.gateway.models).toEqual([]);
    expect(config.gateway.timeoutMs).toBe(60_000);
    expect(config.activeRunTimeoutMs).toBe(0);
  });

  it("loads active run timeout from environment", () => {
    process.env.AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS = "300000";

    const config = loadConfig();

    expect(config.activeRunTimeoutMs).toBe(300000);
  });

  it("throws when gateway enabled but base url or key is missing", () => {
    process.env.VIBE_WORK_LLM_GATEWAY_ENABLED = "true";
    process.env.VIBE_WORK_LLM_GATEWAY_BASE_URL = "http://127.0.0.1:31317";
    delete process.env.VIBE_WORK_LLM_GATEWAY_API_KEY;

    expect(() => loadConfig()).toThrow("VIBE_WORK_LLM_GATEWAY_API_KEY is required");
  });

  it("falls back to empty model list when JSON is invalid", () => {
    process.env.VIBE_WORK_LLM_GATEWAY_ENABLED = "true";
    process.env.VIBE_WORK_LLM_GATEWAY_BASE_URL = "http://127.0.0.1:31317";
    process.env.VIBE_WORK_LLM_GATEWAY_API_KEY = "sk-test";
    process.env.VIBE_WORK_LLM_GATEWAY_MODELS_JSON = "{bad-json";

    const config = loadConfig();

    expect(config.gateway.models).toEqual([]);
  });

  it("redacts key fields via summarizeGatewayConfig", () => {
    process.env.VIBE_WORK_LLM_GATEWAY_ENABLED = "true";
    process.env.VIBE_WORK_LLM_GATEWAY_BASE_URL = "http://127.0.0.1:31317";
    process.env.VIBE_WORK_LLM_GATEWAY_API_KEY = "sk-test";

    const config = loadConfig();
    const summary = summarizeGatewayConfig(config.gateway) as Record<string, unknown>;

    expect(summary.hasApiKey).toBe(true);
    expect(summary.hasAnthropicAuthToken).toBe(true);
    expect(summary).not.toHaveProperty("apiKey");
    expect(summary).not.toHaveProperty("anthropicAuthToken");
  });

  it("derives provider env from unified gateway config", () => {
    const env = deriveProviderEnv({
      enabled: true,
      baseUrl: "http://gateway.test/v1",
      apiKey: "sk-test",
      timeoutMs: 60_000,
      models: [],
      anthropicDefaultModel: "gpt-5.5"
    });

    expect(env.OPENAI_BASE_URL).toBe("http://gateway.test/v1");
    expect(env.OPENAI_API_KEY).toBe("sk-test");
    expect(env.VIBE_WORK_ANTHROPIC_BASE_URL).toBe("http://gateway.test");
    expect(env.VIBE_WORK_ANTHROPIC_AUTH_TOKEN).toBe("sk-test");
    expect(env.VIBE_WORK_ANTHROPIC_DEFAULT_MODEL).toBe("gpt-5.5");
  });
});

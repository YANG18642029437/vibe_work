import { CodexExecProvider } from "./codex-exec-provider";
import { ClaudeProvider } from "./claude-provider";
import { FakeProvider } from "./fake-provider";
import type { ProviderAdapter, ProviderName, RunnerMode } from "./provider-adapter";

export function resolveProvider(provider: ProviderName, runnerMode: RunnerMode): ProviderAdapter {
  if (provider === "codex" && runnerMode === "codex_exec") {
    return new CodexExecProvider();
  }
  if (provider === "claude" && runnerMode === "claude_sdk") {
    return new ClaudeProvider();
  }
  return new FakeProvider();
}

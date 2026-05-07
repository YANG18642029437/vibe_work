import { FakeProvider } from "./fake-provider";
import type { ProviderAdapter, ProviderName, RunnerMode } from "./provider-adapter";

export function resolveProvider(_provider: ProviderName, _runnerMode: RunnerMode): ProviderAdapter {
  return new FakeProvider();
}

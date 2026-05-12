const DEFAULT_CONTEXT_WINDOW = 200_000;
const CODEX_DEFAULT_CONTEXT_WINDOW = 258_000;
const CLAUDE_EXTENDED_CONTEXT_WINDOW = 1_000_000;

const MODEL_CONTEXT_WINDOWS: Record<string, number> = {
  opus: 200_000,
  sonnet: 200_000,
  haiku: 200_000,
  gemini: 1_000_000,
  "gpt-5": CODEX_DEFAULT_CONTEXT_WINDOW,
  codex: CODEX_DEFAULT_CONTEXT_WINDOW,
  "gpt-4": 128_000,
  "gpt-4o": 128_000,
  "gpt-4-turbo": 128_000,
};

export interface ProviderContextUsagePayload {
  usedTokens: number;
  totalTokens: number;
  remainingTokens: number;
  usedPercent: number;
  remainingPercent: number;
  source: "provider";
}

export function resolveModelContextWindow(
  model: string | undefined,
  provider?: "codex" | "claude"
): number {
  if (!model) {
    return provider === "codex" ? CODEX_DEFAULT_CONTEXT_WINDOW : DEFAULT_CONTEXT_WINDOW;
  }

  const lowerModel = model.toLowerCase();
  if (lowerModel.includes("[1m]")) {
    return CLAUDE_EXTENDED_CONTEXT_WINDOW;
  }

  if (lowerModel.includes("gpt-5") || lowerModel.includes("codex")) {
    return CODEX_DEFAULT_CONTEXT_WINDOW;
  }

  for (const [prefix, size] of Object.entries(MODEL_CONTEXT_WINDOWS)) {
    if (lowerModel.startsWith(prefix)) {
      return size;
    }
  }

  const claudeMatch = lowerModel.match(/claude-(?:(\w+)-\d|(\d+-\d+-)?(\w+))/);
  if (claudeMatch) {
    const family = claudeMatch[1] || claudeMatch[3];
    if (family && MODEL_CONTEXT_WINDOWS[family]) {
      return MODEL_CONTEXT_WINDOWS[family];
    }
  }

  if (lowerModel.includes("gemini")) {
    return MODEL_CONTEXT_WINDOWS.gemini ?? DEFAULT_CONTEXT_WINDOW;
  }

  return provider === "codex" ? CODEX_DEFAULT_CONTEXT_WINDOW : DEFAULT_CONTEXT_WINDOW;
}

export function buildProviderContextUsage(
  usedTokens: number,
  totalTokens: number
): ProviderContextUsagePayload | undefined {
  if (!Number.isFinite(usedTokens) || usedTokens <= 0) {
    return undefined;
  }
  if (!Number.isFinite(totalTokens) || totalTokens <= 0) {
    return undefined;
  }

  const safeUsedTokens = Math.max(0, Math.round(usedTokens));
  const safeTotalTokens = Math.max(1, Math.round(totalTokens));
  const remainingTokens = Math.max(0, safeTotalTokens - safeUsedTokens);
  const usedPercent = Math.max(0, Math.min(100, Math.round((safeUsedTokens / safeTotalTokens) * 100)));
  const remainingPercent = Math.max(0, Math.min(100, Math.round((remainingTokens / safeTotalTokens) * 100)));

  return {
    usedTokens: safeUsedTokens,
    totalTokens: safeTotalTokens,
    remainingTokens,
    usedPercent,
    remainingPercent,
    source: "provider",
  };
}

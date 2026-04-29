import type { PiAgentConfig } from "../config.js";
import { PiAgentError, type PlanningBuildResponse } from "../planning/planning-schema.js";

const SYSTEM_PROMPT = `
你是一个代码执行规划助手。你必须只返回 JSON，不要返回 markdown。
输出结构：
{
  "strategy": "short_snake_case_strategy",
  "steps": ["步骤1", "步骤2", "步骤3"],
  "command": "一条可直接执行的 shell 命令",
  "codeReferences": [
    { "path": "index.html", "source": "pi_agent_llm" }
  ]
}
约束：
1) command 必须是单条命令；
2) 不要包含反引号；
3) command 不能为空；
4) codeReferences 可选，但若给出必须是数组，path 不能为空。
5) 你是 sandbox-aware planner：不要假设在 pi-agent 所在机器上直接读写文件或运行命令，读写和执行都应面向 task sandbox。
`;

const stripJsonFence = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed.startsWith("```")) {
    return trimmed;
  }
  return trimmed.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "").trim();
};

const readSteps = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean);
};

const extractResponsesContent = (payload: unknown): string => {
  const node = payload as Record<string, unknown>;
  if (typeof node.output_text === "string" && node.output_text.trim().length > 0) {
    return node.output_text;
  }
  if (!Array.isArray(node.output)) {
    return "";
  }
  let buffer = "";
  for (const item of node.output) {
    const contents = (item as Record<string, unknown>).content;
    if (!Array.isArray(contents)) {
      continue;
    }
    for (const part of contents) {
      const partNode = part as Record<string, unknown>;
      if (partNode.type === "output_text" && typeof partNode.text === "string") {
        buffer += partNode.text;
      }
    }
  }
  return buffer;
};

const extractChatContent = (payload: unknown): string => {
  const choices = (payload as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return "";
  }
  const message = ((choices[0] as Record<string, unknown>).message ?? {}) as Record<string, unknown>;
  const content = message.content;
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content.map((item) => ((item as Record<string, unknown>).text ?? "") as string).join("");
};

const readCodeReferences = (value: unknown): { path: string; source: string }[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return null;
      }
      const node = item as Record<string, unknown>;
      const path = typeof node.path === "string" ? node.path.trim() : "";
      const source = typeof node.source === "string" && node.source.trim().length > 0 ? node.source.trim() : "pi_agent_llm";
      if (!path) {
        return null;
      }
      return { path, source };
    })
    .filter((item): item is { path: string; source: string } => item !== null);
};

export class OpenAiCompatibleProvider {
  constructor(private readonly config: PiAgentConfig) {}

  isEnabled(): boolean {
    return Boolean(this.config.apiKey && this.config.baseUrl && this.config.model);
  }

  async buildPlanning(prompt: string): Promise<Omit<PlanningBuildResponse, "latencyMs" | "sessionKey" | "runtime">> {
    if (!this.isEnabled()) {
      throw new PiAgentError("PI_PROVIDER_DISABLED", "provider is not configured", 503);
    }

    const errors: string[] = [];
    try {
      return await this.buildFromResponses(prompt);
    } catch (error) {
      errors.push(`responses=${(error as Error).message}`);
    }

    try {
      return await this.buildFromChatCompletions(prompt);
    } catch (error) {
      errors.push(`chat=${(error as Error).message}`);
    }

    throw new PiAgentError("PI_PLANNING_FAILED", errors.join(", "), 502);
  }

  private async buildFromResponses(prompt: string): Promise<Omit<PlanningBuildResponse, "latencyMs" | "sessionKey" | "runtime">> {
    const payload = await this.postJson(`${this.config.baseUrl}/responses`, {
      model: this.config.model,
      input: [
        {
          role: "system",
          content: [{ type: "input_text", text: SYSTEM_PROMPT }]
        },
        {
          role: "user",
          content: [{ type: "input_text", text: prompt }]
        }
      ],
      text: { format: { type: "json_object" } }
    });
    return this.parsePlanning(extractResponsesContent(payload), prompt);
  }

  private async buildFromChatCompletions(prompt: string): Promise<Omit<PlanningBuildResponse, "latencyMs" | "sessionKey" | "runtime">> {
    const payload = await this.postJson(`${this.config.baseUrl}/chat/completions`, {
      model: this.config.model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt }
      ],
      response_format: { type: "json_object" }
    });
    return this.parsePlanning(extractChatContent(payload), prompt);
  }

  private async postJson(endpoint: string, body: unknown): Promise<unknown> {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.config.apiKey ?? ""}`
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(1_000, this.config.timeoutMs))
    });
    const text = await response.text();
    const payload = text.trim().length > 0 ? JSON.parse(text) : {};
    if (!response.ok) {
      const detail = (payload as { error?: { message?: string }; detail?: string }).error?.message
        ?? (payload as { detail?: string }).detail
        ?? response.statusText;
      throw new PiAgentError("PI_PROVIDER_ERROR", `status=${response.status}, detail=${detail}`, response.status);
    }
    return payload;
  }

  private parsePlanning(content: string, prompt: string): Omit<PlanningBuildResponse, "latencyMs" | "sessionKey" | "runtime"> {
    if (!content || content.trim().length === 0) {
      throw new PiAgentError("PI_PLANNING_FAILED", "provider content is empty", 502);
    }
    const parsed = JSON.parse(stripJsonFence(content)) as Record<string, unknown>;
    const strategy = typeof parsed.strategy === "string" && parsed.strategy.trim().length > 0
      ? parsed.strategy.trim()
      : "llm_generated";
    const command = typeof parsed.command === "string" ? parsed.command.trim() : "";
    const steps = readSteps(parsed.steps);
    if (!command) {
      throw new PiAgentError("PI_PLANNING_FAILED", "provider command is empty", 502);
    }
    return {
      mode: "pi-llm",
      prompt,
      strategy,
      steps: steps.length > 0 ? steps : ["分析自然语言目标", "生成执行命令", "返回执行计划"],
      command,
      codeReferences: readCodeReferences(parsed.codeReferences),
      provider: this.config.provider,
      model: this.config.model
    };
  }
}

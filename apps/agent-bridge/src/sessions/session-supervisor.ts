import { randomUUID } from "node:crypto";
import type { AgentBridgeConfig, BridgeProviderName, BridgeRunnerMode } from "../config.js";
import type { AgentProvider } from "../providers/types.js";
import { BridgeSession } from "./bridge-session.js";

export interface SessionSupervisorOptions {
  config: AgentBridgeConfig;
  providers: AgentProvider[];
}

export interface CreateBridgeSessionInput {
  provider?: BridgeProviderName;
  runnerMode?: BridgeRunnerMode;
  workspacePath?: string;
  externalSessionId?: string;
}

export interface SendBridgeMessageInput {
  text: string;
  messageId?: string;
}

export class SessionSupervisor {
  private readonly config: AgentBridgeConfig;
  private readonly providers = new Map<BridgeProviderName, AgentProvider>();
  private readonly sessions = new Map<string, BridgeSession>();

  constructor(options: SessionSupervisorOptions) {
    this.config = options.config;
    for (const provider of options.providers) {
      this.providers.set(provider.name, provider);
    }
  }

  async createSession(input: CreateBridgeSessionInput = {}) {
    const providerName = input.provider ?? this.config.defaultProvider;
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new Error(`provider ${providerName} is not registered`);
    }
    const runnerMode = input.runnerMode ?? this.defaultRunnerMode(providerName);
    const bridgeSessionId = randomUUID();
    const session = await BridgeSession.create({
      id: bridgeSessionId,
      provider,
      providerName,
      runnerMode,
      workspacePath: input.workspacePath ?? this.config.workspacePath,
      externalSessionId: input.externalSessionId,
      config: this.config
    });
    this.sessions.set(bridgeSessionId, session);
    return {
      bridgeSessionId,
      provider: providerName,
      runnerMode,
      status: session.status,
      workspacePath: session.workspacePath
    };
  }

  getSession(id: string): BridgeSession | undefined {
    return this.sessions.get(id);
  }

  requireSession(id: string): BridgeSession {
    const session = this.getSession(id);
    if (!session) {
      throw new Error(`bridge session ${id} not found`);
    }
    return session;
  }

  async sendMessage(sessionId: string, input: SendBridgeMessageInput) {
    const messageId = input.messageId ?? randomUUID();
    const runId = await this.requireSession(sessionId).sendMessage({ messageId, text: input.text });
    return { accepted: true, runId };
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.sessions.values()].map((session) => session.close()));
    this.sessions.clear();
  }

  private defaultRunnerMode(provider: BridgeProviderName): BridgeRunnerMode {
    if (provider === "claude") return "claude_sdk";
    return this.config.defaultRunnerMode;
  }
}

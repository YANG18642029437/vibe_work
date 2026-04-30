import type { AgentBridgeConfig, BridgeProviderName, BridgeRunnerMode } from "../config.js";
import type { BridgeEvent } from "../events/bridge-event.js";

export interface UserPrompt {
  messageId: string;
  text: string;
  timestamp?: string;
}

export interface ProviderStartOptions {
  sessionId: string;
  workspacePath: string;
  provider: BridgeProviderName;
  runnerMode: BridgeRunnerMode;
  externalSessionId?: string;
  config: AgentBridgeConfig;
}

export interface ProviderSession {
  readonly externalSessionId?: string;
  readonly events: AsyncIterable<BridgeEvent>;
  send(message: UserPrompt): Promise<void>;
  interrupt(): Promise<void>;
  approve?(approvalId: string, decision: "approve" | "deny", feedback?: string): Promise<void>;
  isAlive?(): boolean;
  close(): Promise<void>;
}

export interface AgentProvider {
  readonly name: BridgeProviderName;
  start(options: ProviderStartOptions): Promise<ProviderSession>;
}

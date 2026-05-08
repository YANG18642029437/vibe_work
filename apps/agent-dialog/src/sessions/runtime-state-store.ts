import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RuntimeDefaults } from "../providers/provider-adapter";

interface SessionRecordInput {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  stateRoot: string;
  externalSessionId: string | null;
  defaults: RuntimeDefaults;
}

interface ProcessStateInput {
  processState: string;
  externalSessionId: string | null;
  activeRunId?: string;
}

interface BrowserLeaseInput {
  browserClientId: string | null;
  replacedPrevious: boolean;
}

interface HistoryInputItem {
  messageId: string;
  runId: string;
  text: string;
  attachments: unknown[];
  browserClientId?: string;
  effective: RuntimeDefaults;
  queuedAt: string;
}

export class RuntimeStateStore {
  constructor(private readonly stateRoot: string) {}

  initialize(input: SessionRecordInput): void {
    mkdirSync(this.stateRoot, { recursive: true });
    const dirs = providerStateDirs(this.stateRoot);
    mkdirSync(dirs.codex, { recursive: true });
    mkdirSync(dirs.claude, { recursive: true });
    mkdirSync(dirs.yep, { recursive: true });

    this.writeJson("session.json", withTimestamp(input));
    this.writeJson("runtime-defaults.json", withTimestamp(input.defaults));
    this.writeJson("browser-lease.json", withTimestamp<BrowserLeaseInput>({
      browserClientId: null,
      replacedPrevious: false
    }));
    this.writeJson("process-state.json", withTimestamp<ProcessStateInput>({
      processState: "idle",
      externalSessionId: input.externalSessionId,
      activeRunId: undefined
    }));

    if (!existsSync(this.pathOf("history-inputs.json"))) {
      this.writeJson("history-inputs.json", withTimestamp({ items: [] as HistoryInputItem[] }));
    }
    if (!existsSync(this.pathOf("transcript-index.json"))) {
      this.writeJson("transcript-index.json", withTimestamp({ items: [] as unknown[] }));
    }
  }

  persistSession(input: SessionRecordInput): void {
    this.writeJson("session.json", withTimestamp(input));
  }

  persistProcessState(input: ProcessStateInput): void {
    this.writeJson("process-state.json", withTimestamp(input));
  }

  persistBrowserLease(input: BrowserLeaseInput): void {
    this.writeJson("browser-lease.json", withTimestamp(input));
  }

  appendHistoryInput(item: HistoryInputItem): void {
    const filePath = this.pathOf("history-inputs.json");
    const existing = this.readJson(filePath, { items: [] as HistoryInputItem[] });
    const items = Array.isArray(existing.items) ? existing.items : [];
    const next = [...items, item].slice(-200);
    this.writeJson("history-inputs.json", withTimestamp({ items: next }));
  }

  private pathOf(name: string): string {
    return join(this.stateRoot, name);
  }

  private writeJson(name: string, value: unknown): void {
    writeFileSync(this.pathOf(name), `${JSON.stringify(value, null, 2)}\n`, "utf8");
  }

  private readJson<T>(filePath: string, fallback: T): T {
    try {
      const raw = readFileSync(filePath, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
}

export function providerStateDirs(stateRoot: string) {
  return {
    codex: join(stateRoot, "codex"),
    claude: join(stateRoot, "claude"),
    yep: join(stateRoot, "yep")
  };
}

function withTimestamp<T>(value: T) {
  return {
    ...value,
    updatedAt: new Date().toISOString()
  };
}

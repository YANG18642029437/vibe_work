import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentEventEnvelope } from "../events/agent-event";
import type { RuntimeDefaults } from "../providers/provider-adapter";
import type { ProviderModelOption } from "../providers/provider-registry";
import type { UploadedFile } from "../uploads/uploaded-file";
import { ChunkedTranscriptStore, type LoadTranscriptPageOutput } from "./chunked-transcript-store";
import type { LastRunSnapshot } from "./process-queue-state";
import { SessionMetadataStore } from "./session-metadata-store";

interface SessionRecordInput {
  agentDialogSessionId: string;
  projectId: string;
  agentSessionId: string;
  provider: string;
  runnerMode: string;
  workspacePath: string;
  stateRoot: string;
  availableModels: string[];
  availableModelOptions?: ProviderModelOption[];
  gateway: {
    enabled: boolean;
    source: string;
    baseUrl?: string;
  };
  externalSessionId: string | null;
  defaults: RuntimeDefaults;
  modeVersion: number;
}

export interface SessionRecord extends SessionRecordInput {
  updatedAt?: string;
}

interface ProcessStateInput {
  processState: string;
  externalSessionId: string | null;
  activeRunId?: string;
  activeMessageId?: string;
  activeStartedAt?: string;
  activeDeadlineAt?: string;
  queuedCount?: number;
  queueUpdatedAt?: string;
  lastRun?: LastRunSnapshot | null;
}

interface BrowserLeaseInput {
  browserClientId: string | null;
  replacedPrevious: boolean;
}

interface HistoryInputItem {
  messageId: string;
  runId: string;
  text: string;
  attachments: UploadedFile[];
  browserClientId?: string;
  effective: RuntimeDefaults;
  queuedAt: string;
}

interface TranscriptInput {
  direction?: "backward" | "forward";
  beforeSeq?: number;
  afterSeq?: number;
  limit?: number;
  sessionId?: string;
}

type TranscriptOutput = LoadTranscriptPageOutput;

export interface PendingApprovalRecord {
  approvalId: string;
  runId?: string;
  title: string;
  body?: string;
  createdAt: string;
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
    new ChunkedTranscriptStore(this.stateRoot).initialize();
    if (!existsSync(this.pathOf("pending-approvals.json"))) {
      this.writeJson("pending-approvals.json", withTimestamp({ items: [] as PendingApprovalRecord[] }));
    }
    new SessionMetadataStore(this.stateRoot).initialize({
      projectId: input.projectId,
      workspacePath: input.workspacePath
    });
  }

  persistSession(input: SessionRecordInput): void {
    this.writeJson("session.json", withTimestamp(input));
  }

  persistRuntimeDefaults(defaults: RuntimeDefaults): void {
    this.writeJson("runtime-defaults.json", withTimestamp(defaults));
  }

  loadSession(): SessionRecord | null {
    const record = this.readJson<SessionRecord | null>(this.pathOf("session.json"), null);
    if (!record || typeof record !== "object") {
      return null;
    }
    if (!record.agentDialogSessionId || !record.workspacePath || !record.stateRoot || !record.defaults) {
      return null;
    }
    return record;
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

  appendTranscriptEvent(event: AgentEventEnvelope): void {
    if (event.type === "heartbeat") {
      return;
    }
    new ChunkedTranscriptStore(this.stateRoot).append(event);
  }

  loadTranscript(input: TranscriptInput = {}): TranscriptOutput {
    return new ChunkedTranscriptStore(this.stateRoot).load(input);
  }

  loadPendingApprovals(): PendingApprovalRecord[] {
    const filePath = this.pathOf("pending-approvals.json");
    const existing = this.readJson(filePath, { items: [] as PendingApprovalRecord[] });
    return Array.isArray(existing.items) ? existing.items : [];
  }

  persistPendingApprovals(items: PendingApprovalRecord[]): void {
    this.writeJson("pending-approvals.json", withTimestamp({ items }));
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

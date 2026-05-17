import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const METADATA_FILE_NAME = "session-metadata.json";
const SCHEMA_VERSION = 1;

export type SessionTitleSource = "first_user_message" | "manual" | "fallback";

export interface SessionMetadataSummary {
  messageCount: number;
  lastMessageAt?: string;
  lastUserMessage?: string;
  lastAssistantMessage?: string;
}

export interface SessionMetadataRecord {
  agentSessionId: string;
  agentDialogSessionId: string;
  externalSessionId: string | null;
  provider: string;
  runnerMode: string;
  title: string;
  titleSource: SessionTitleSource;
  starred: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
  summary: SessionMetadataSummary;
}

export interface SessionMetadataIndex {
  schemaVersion: number;
  projectId: string | null;
  workspacePath: string | null;
  sessions: SessionMetadataRecord[];
}

interface InitializeInput {
  projectId?: string | null;
  workspacePath?: string | null;
}

interface ListSessionsInput {
  projectId?: string;
  includeArchived?: boolean;
  limit?: number;
}

interface ListSessionsOutput {
  sessions: SessionMetadataRecord[];
}

interface UpdateSessionInput {
  title?: string;
  starred?: boolean;
  archived?: boolean;
}

interface RecordMessageInput {
  role: "user" | "assistant";
  text: string;
}

export class SessionMetadataStore {
  private readonly filePath: string;

  constructor(private readonly stateRoot: string) {
    this.filePath = join(stateRoot, METADATA_FILE_NAME);
  }

  initialize(input: InitializeInput = {}): SessionMetadataIndex {
    mkdirSync(this.stateRoot, { recursive: true });
    if (existsSync(this.filePath)) {
      return this.readIndex();
    }
    const index = emptyIndex(input.projectId ?? null, input.workspacePath ?? null);
    this.writeIndex(index);
    return index;
  }

  upsertSession(record: SessionMetadataRecord): SessionMetadataRecord {
    const index = this.readIndex();
    const current = index.sessions.find((item) => item.agentDialogSessionId === record.agentDialogSessionId);
    const nextRecord = mergeSessionRecord(current, record);
    const sessions = [
      nextRecord,
      ...index.sessions.filter((item) => item.agentDialogSessionId !== record.agentDialogSessionId)
    ];
    this.writeIndex({
      ...index,
      projectId: index.projectId ?? null,
      workspacePath: index.workspacePath ?? null,
      sessions
    });
    return nextRecord;
  }

  listSessions(input: ListSessionsInput = {}): ListSessionsOutput {
    const index = this.readIndex();
    if (input.projectId && index.projectId !== input.projectId) {
      return { sessions: [] };
    }
    const limit = Math.max(1, Math.min(input.limit ?? 20, 100));
    const sessions = index.sessions
      .filter((session) => input.includeArchived || !session.archived)
      .sort(compareSessions)
      .slice(0, limit);
    return { sessions };
  }

  getSession(sessionId: string): SessionMetadataRecord | null {
    return this.readIndex().sessions.find((session) => session.agentDialogSessionId === sessionId) ?? null;
  }

  updateSession(sessionId: string, input: UpdateSessionInput): SessionMetadataRecord | null {
    const current = this.getSession(sessionId);
    if (!current) {
      return null;
    }
    const now = new Date().toISOString();
    const title = input.title === undefined ? current.title : input.title.trim();
    if (!title) {
      throw new Error("INVALID_SESSION_METADATA");
    }
    return this.upsertSession({
      ...current,
      title,
      titleSource: input.title === undefined ? current.titleSource : "manual",
      starred: input.starred ?? current.starred,
      archived: input.archived ?? current.archived,
      updatedAt: now,
      lastSeenAt: now
    });
  }

  recordMessage(sessionId: string, input: RecordMessageInput): SessionMetadataRecord | null {
    const current = this.getSession(sessionId);
    if (!current) {
      return null;
    }
    const now = new Date().toISOString();
    const text = compactText(input.text, 120);
    const summary: SessionMetadataSummary = {
      ...current.summary,
      messageCount: current.summary.messageCount + 1,
      lastMessageAt: now,
      ...(input.role === "user" ? { lastUserMessage: text } : {}),
      ...(input.role === "assistant" ? { lastAssistantMessage: text } : {})
    };
    return this.upsertSession({
      ...current,
      title: nextTitle(current, input),
      titleSource: nextTitleSource(current, input),
      summary,
      updatedAt: now,
      lastSeenAt: now
    });
  }

  private readIndex(): SessionMetadataIndex {
    mkdirSync(this.stateRoot, { recursive: true });
    if (!existsSync(this.filePath)) {
      return this.initialize();
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<SessionMetadataIndex>;
      return {
        schemaVersion: parsed.schemaVersion === SCHEMA_VERSION ? parsed.schemaVersion : SCHEMA_VERSION,
        projectId: typeof parsed.projectId === "string" ? parsed.projectId : null,
        workspacePath: typeof parsed.workspacePath === "string" ? parsed.workspacePath : null,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions.filter(isSessionMetadataRecord) : []
      };
    } catch {
      this.moveCorruptFileAside();
      const index = emptyIndex(null, null);
      this.writeIndex(index);
      return index;
    }
  }

  private writeIndex(index: SessionMetadataIndex): void {
    mkdirSync(this.stateRoot, { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");
    renameSync(tempPath, this.filePath);
  }

  private moveCorruptFileAside(): void {
    if (!existsSync(this.filePath)) {
      return;
    }
    renameSync(this.filePath, `${this.filePath}.corrupt.${Date.now()}`);
  }
}

function emptyIndex(projectId: string | null, workspacePath: string | null): SessionMetadataIndex {
  return {
    schemaVersion: SCHEMA_VERSION,
    projectId,
    workspacePath,
    sessions: []
  };
}

function mergeSessionRecord(
  current: SessionMetadataRecord | undefined,
  incoming: SessionMetadataRecord
): SessionMetadataRecord {
  if (!current) {
    return incoming;
  }
  const hasConversationSummary = current.summary.messageCount > 0 || Boolean(current.summary.lastMessageAt);
  const preserveExistingTitle =
    (incoming.titleSource === "fallback" && (current.titleSource !== "fallback" || hasConversationSummary)) ||
    (current.titleSource === "manual" && incoming.titleSource !== "manual");
  return {
    ...current,
    ...incoming,
    createdAt: current.createdAt,
    title: preserveExistingTitle ? current.title : incoming.title,
    titleSource: preserveExistingTitle ? current.titleSource : incoming.titleSource,
    summary: {
      ...current.summary,
      ...incoming.summary,
      messageCount: Math.max(current.summary.messageCount, incoming.summary.messageCount)
    }
  };
}

function compareSessions(a: SessionMetadataRecord, b: SessionMetadataRecord): number {
  if (a.starred !== b.starred) {
    return a.starred ? -1 : 1;
  }
  if (a.archived !== b.archived) {
    return a.archived ? 1 : -1;
  }
  return Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt);
}

function nextTitle(current: SessionMetadataRecord, input: RecordMessageInput): string {
  if (current.titleSource !== "fallback" || input.role !== "user" || current.summary.messageCount > 0) {
    return current.title;
  }
  return compactText(input.text, 48) || current.title;
}

function nextTitleSource(current: SessionMetadataRecord, input: RecordMessageInput): SessionTitleSource {
  if (current.titleSource !== "fallback" || input.role !== "user" || current.summary.messageCount > 0) {
    return current.titleSource;
  }
  return compactText(input.text, 48) ? "first_user_message" : current.titleSource;
}

function compactText(text: string, maxLength: number): string {
  const compacted = text.trim().replace(/\s+/g, " ");
  return compacted.length > maxLength ? compacted.slice(0, maxLength) : compacted;
}

function isSessionMetadataRecord(input: unknown): input is SessionMetadataRecord {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  const value = input as Partial<SessionMetadataRecord>;
  return (
    typeof value.agentSessionId === "string" &&
    typeof value.agentDialogSessionId === "string" &&
    typeof value.provider === "string" &&
    typeof value.runnerMode === "string" &&
    typeof value.title === "string" &&
    (value.titleSource === "first_user_message" || value.titleSource === "manual" || value.titleSource === "fallback") &&
    typeof value.starred === "boolean" &&
    typeof value.archived === "boolean" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    typeof value.lastSeenAt === "string" &&
    typeof value.summary === "object" &&
    value.summary !== null &&
    typeof value.summary.messageCount === "number"
  );
}

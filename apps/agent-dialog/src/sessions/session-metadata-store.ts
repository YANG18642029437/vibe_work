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
    const nextRecord = current ? { ...current, ...record } : record;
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
    const limit = Math.max(1, Math.min(input.limit ?? 20, 100));
    const sessions = this.readIndex().sessions
      .filter((session) => input.includeArchived || !session.archived)
      .filter((session) => !input.projectId || session.agentSessionId === input.projectId || session.agentDialogSessionId === input.projectId)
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

function compareSessions(a: SessionMetadataRecord, b: SessionMetadataRecord): number {
  if (a.starred !== b.starred) {
    return a.starred ? -1 : 1;
  }
  if (a.archived !== b.archived) {
    return a.archived ? 1 : -1;
  }
  return Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt);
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

import { createHash, randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PlanningBuildResponse } from "../planning/planning-schema.js";

interface SessionHeader {
  type: "session";
  version: 3;
  id: string;
  key: string;
  timestamp: string;
  cwd: string;
}

interface SessionEntryBase {
  type: string;
  id: string;
  parentId: string | null;
  timestamp: string;
}

interface UserMessageEntry extends SessionEntryBase {
  type: "message";
  message: {
    role: "user";
    content: string;
    timestamp: number;
  };
}

interface PlanningResultEntry extends SessionEntryBase {
  type: "custom";
  customType: "planning_result";
  data: {
    mode: PlanningBuildResponse["mode"];
    strategy: string;
    command: string;
    codeReferences: PlanningBuildResponse["codeReferences"];
  };
}

export interface ResolvedSession {
  sessionId: string;
  sessionKey: string;
  transcriptPath: string;
}

const SESSION_FILE_PATTERN = /[^a-zA-Z0-9._-]+/g;

const toSessionFileName = (sessionKey: string): string => sessionKey.replace(SESSION_FILE_PATTERN, "_");

const createSessionId = (sessionKey: string): string => {
  const digest = createHash("sha256").update(sessionKey).digest("hex").slice(0, 16);
  return `session_${digest}`;
};

const createEntryId = (): string => randomUUID().slice(0, 8);

export class SessionManager {
  constructor(
    private readonly transcriptDir: string,
    private readonly cwd: string = process.cwd()
  ) {}

  async resolve(sessionKey: string): Promise<ResolvedSession> {
    await mkdir(this.transcriptDir, { recursive: true });
    const transcriptPath = path.join(this.transcriptDir, `${toSessionFileName(sessionKey)}.jsonl`);
    const sessionId = createSessionId(sessionKey);
    try {
      await readFile(transcriptPath, "utf8");
    } catch {
      const header: SessionHeader = {
        type: "session",
        version: 3,
        id: sessionId,
        key: sessionKey,
        timestamp: new Date().toISOString(),
        cwd: this.cwd
      };
      await writeFile(transcriptPath, `${JSON.stringify(header)}\n`, "utf8");
    }
    return { sessionId, sessionKey, transcriptPath };
  }

  async appendPlanning(session: ResolvedSession, prompt: string, planning: PlanningBuildResponse): Promise<void> {
    const parentId = await this.readLastEntryId(session.transcriptPath);
    const now = new Date();
    const messageEntry: UserMessageEntry = {
      type: "message",
      id: createEntryId(),
      parentId,
      timestamp: now.toISOString(),
      message: {
        role: "user",
        content: prompt,
        timestamp: now.getTime()
      }
    };
    const planningEntry: PlanningResultEntry = {
      type: "custom",
      id: createEntryId(),
      parentId: messageEntry.id,
      timestamp: new Date().toISOString(),
      customType: "planning_result",
      data: {
        mode: planning.mode,
        strategy: planning.strategy,
        command: planning.command,
        codeReferences: planning.codeReferences
      }
    };
    await appendFile(session.transcriptPath, `${JSON.stringify(messageEntry)}\n${JSON.stringify(planningEntry)}\n`, "utf8");
  }

  private async readLastEntryId(transcriptPath: string): Promise<string | null> {
    const content = await readFile(transcriptPath, "utf8");
    const entries = content.split("\n").filter(Boolean).map((line) => JSON.parse(line) as { type: string; id?: string });
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index];
      if (entry.type !== "session" && entry.id) {
        return entry.id;
      }
    }
    return null;
  }
}

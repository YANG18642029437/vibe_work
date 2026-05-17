import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RuntimeStateStore } from "../../src/sessions/runtime-state-store";
import { SessionMetadataStore, type SessionMetadataRecord } from "../../src/sessions/session-metadata-store";

describe("session metadata store", () => {
  it("creates session-metadata.json when initialized", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-init-");
    const store = new SessionMetadataStore(stateRoot);

    const index = store.initialize({
      projectId: "project_1",
      workspacePath: "/workspace/projects/project_1"
    });

    expect(index).toMatchObject({
      schemaVersion: 1,
      projectId: "project_1",
      workspacePath: "/workspace/projects/project_1",
      sessions: []
    });
    expect(existsSync(join(stateRoot, "session-metadata.json"))).toBe(true);
  });

  it("upserts one session by agentDialogSessionId", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-upsert-");
    const store = new SessionMetadataStore(stateRoot);

    store.upsertSession(record({ agentDialogSessionId: "adlg_1", title: "First title" }));
    store.upsertSession(record({ agentDialogSessionId: "adlg_1", title: "Updated title", starred: true }));

    const sessions = store.listSessions({ includeArchived: true }).sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      agentDialogSessionId: "adlg_1",
      title: "Updated title",
      starred: true
    });
  });

  it("does not let restore upserts erase accumulated message summary", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-summary-");
    const store = new SessionMetadataStore(stateRoot);

    store.upsertSession(record({
      agentDialogSessionId: "adlg_1",
      summary: {
        messageCount: 12,
        lastMessageAt: "2026-05-11T12:30:00.000Z",
        lastUserMessage: "继续"
      }
    }));
    store.upsertSession(record({
      agentDialogSessionId: "adlg_1",
      summary: {
        messageCount: 0
      }
    }));

    expect(store.getSession("adlg_1")?.summary).toMatchObject({
      messageCount: 12,
      lastMessageAt: "2026-05-11T12:30:00.000Z",
      lastUserMessage: "继续"
    });
  });

  it("keeps an existing title when a restored session only provides a fallback title", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-title-");
    const store = new SessionMetadataStore(stateRoot);

    store.upsertSession(record({
      agentDialogSessionId: "adlg_1",
      title: "创建两个 React 项目",
      titleSource: "first_user_message",
      updatedAt: "2026-05-11T12:00:00.000Z",
      lastSeenAt: "2026-05-11T12:00:00.000Z"
    }));
    store.upsertSession(record({
      agentDialogSessionId: "adlg_1",
      title: "New session 2026-05-17 08:04",
      titleSource: "fallback",
      updatedAt: "2026-05-17T08:04:00.000Z",
      lastSeenAt: "2026-05-17T08:04:00.000Z"
    }));

    expect(store.getSession("adlg_1")).toMatchObject({
      title: "创建两个 React 项目",
      titleSource: "first_user_message",
      updatedAt: "2026-05-17T08:04:00.000Z",
      lastSeenAt: "2026-05-17T08:04:00.000Z"
    });
  });

  it("sorts starred sessions before recent normal sessions", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-sort-");
    const store = new SessionMetadataStore(stateRoot);

    store.upsertSession(record({ agentDialogSessionId: "adlg_old_starred", starred: true, lastSeenAt: "2026-05-11T10:00:00.000Z" }));
    store.upsertSession(record({ agentDialogSessionId: "adlg_recent", starred: false, lastSeenAt: "2026-05-11T12:00:00.000Z" }));
    store.upsertSession(record({ agentDialogSessionId: "adlg_old", starred: false, lastSeenAt: "2026-05-11T09:00:00.000Z" }));

    expect(store.listSessions().sessions.map((session) => session.agentDialogSessionId)).toEqual([
      "adlg_old_starred",
      "adlg_recent",
      "adlg_old"
    ]);
  });

  it("excludes archived sessions unless requested", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-archive-");
    const store = new SessionMetadataStore(stateRoot);

    store.upsertSession(record({ agentDialogSessionId: "adlg_active", archived: false }));
    store.upsertSession(record({ agentDialogSessionId: "adlg_archived", archived: true }));

    expect(store.listSessions().sessions.map((session) => session.agentDialogSessionId)).toEqual(["adlg_active"]);
    expect(store.listSessions({ includeArchived: true }).sessions.map((session) => session.agentDialogSessionId)).toEqual([
      "adlg_active",
      "adlg_archived"
    ]);
  });

  it("moves corrupted persisted state aside and starts with an empty index", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-corrupt-");
    writeFileSync(join(stateRoot, "session-metadata.json"), "{bad json", "utf8");
    const store = new SessionMetadataStore(stateRoot);

    expect(store.listSessions().sessions).toEqual([]);
    expect(readFileSync(join(stateRoot, "session-metadata.json"), "utf8")).toContain("\"sessions\": []");
    expect(readdirSync(stateRoot).some((name) => name.startsWith("session-metadata.json.corrupt."))).toBe(true);
  });

  it("runtime state initialization creates session metadata without overwriting existing history", () => {
    const stateRoot = mkStateRoot("vibe-work-session-metadata-runtime-");
    const metadata = new SessionMetadataStore(stateRoot);
    metadata.upsertSession(record({ agentDialogSessionId: "adlg_existing", title: "Existing" }));

    new RuntimeStateStore(stateRoot).initialize({
      agentDialogSessionId: "adlg_runtime",
      projectId: "project_1",
      agentSessionId: "ags_runtime",
      provider: "codex",
      runnerMode: "codex_app_server",
      workspacePath: "/workspace/projects/project_1",
      stateRoot,
      availableModels: ["gpt-5.5"],
      gateway: { enabled: false, source: "none" },
      externalSessionId: null,
      defaults: { model: "gpt-5.5", permissionMode: "acceptEdits", thinkingEnabled: true },
      modeVersion: 1
    });

    expect(metadata.listSessions({ includeArchived: true }).sessions.map((session) => session.agentDialogSessionId)).toEqual([
      "adlg_existing"
    ]);
  });
});

function mkStateRoot(prefix: string) {
  const stateRoot = mkdtempSync(join(tmpdir(), prefix));
  mkdirSync(stateRoot, { recursive: true });
  return stateRoot;
}

function record(overrides: Partial<SessionMetadataRecord> = {}): SessionMetadataRecord {
  const now = "2026-05-11T12:00:00.000Z";
  return {
    agentSessionId: "ags_1",
    agentDialogSessionId: "adlg_1",
    externalSessionId: null,
    provider: "codex",
    runnerMode: "codex_app_server",
    title: "Session",
    titleSource: "fallback",
    starred: false,
    archived: false,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
    summary: {
      messageCount: 0
    },
    ...overrides
  };
}

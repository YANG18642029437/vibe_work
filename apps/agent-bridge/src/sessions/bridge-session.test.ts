import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../config.js";
import type { BridgeEvent } from "../events/bridge-event.js";
import { MessageQueue } from "./message-queue.js";
import { BridgeSession } from "./bridge-session.js";
import type { AgentProvider, ProviderSession, ProviderStartOptions, UserPrompt } from "../providers/types.js";

class FakeProviderSession implements ProviderSession {
  readonly eventsQueue = new MessageQueue<BridgeEvent>();
  readonly events = this.eventsQueue.generator();
  readonly sent: UserPrompt[] = [];

  async send(message: UserPrompt): Promise<void> {
    this.sent.push(message);
    this.eventsQueue.push({
      type: "run_started",
      sessionId: "bridge-1",
      runId: `run-${this.sent.length}`,
      timestamp: "2026-04-30T00:00:00.000Z"
    });
  }

  async interrupt(): Promise<void> {}
  async close(): Promise<void> {
    this.eventsQueue.close();
  }
}

class FakeProvider implements AgentProvider {
  readonly name = "codex" as const;
  readonly session = new FakeProviderSession();

  async start(_options: ProviderStartOptions): Promise<ProviderSession> {
    return this.session;
  }
}

async function nextEvent(iterator: AsyncIterator<BridgeEvent>): Promise<BridgeEvent> {
  const next = await iterator.next();
  assert.equal(next.done, false);
  return next.value;
}

test("subscribers receive connected event before replayed session events", async () => {
  const provider = new FakeProvider();
  const session = await BridgeSession.create({
    id: "bridge-1",
    provider,
    providerName: "codex",
    runnerMode: "codex_exec_resume",
    workspacePath: "/workspace",
    config: loadConfig({})
  });

  await session.sendMessage({ messageId: "msg-1", text: "hello" });

  const iterator = session.subscribe()[Symbol.asyncIterator]();
  const connected = await nextEvent(iterator);
  const sessionStarted = await nextEvent(iterator);
  const userMessage = await nextEvent(iterator);
  const runStarted = await nextEvent(iterator);

  assert.equal(connected.type, "connected");
  assert.equal(sessionStarted.type, "session_started");
  assert.equal(userMessage.type, "user_message");
  assert.equal(runStarted.type, "run_started");
  await session.close();
});

test("live subscribers receive provider events after subscription", async () => {
  const provider = new FakeProvider();
  const session = await BridgeSession.create({
    id: "bridge-1",
    provider,
    providerName: "codex",
    runnerMode: "codex_exec_resume",
    workspacePath: "/workspace",
    config: loadConfig({})
  });
  const iterator = session.subscribe()[Symbol.asyncIterator]();

  assert.equal((await nextEvent(iterator)).type, "connected");
  assert.equal((await nextEvent(iterator)).type, "session_started");
  await session.sendMessage({ messageId: "msg-1", text: "hello" });

  assert.equal((await nextEvent(iterator)).type, "user_message");
  assert.equal((await nextEvent(iterator)).type, "run_started");
  await session.close();
});

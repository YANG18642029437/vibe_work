import assert from "node:assert/strict";
import { after, test } from "node:test";
import type { AddressInfo } from "node:net";
import { loadConfig } from "../config.js";
import type { BridgeEvent } from "../events/bridge-event.js";
import type { AgentProvider, ProviderSession, ProviderStartOptions, UserPrompt } from "../providers/types.js";
import { buildServer } from "../server.js";
import { MessageQueue } from "../sessions/message-queue.js";
import { SessionSupervisor } from "../sessions/session-supervisor.js";

class FakeProviderSession implements ProviderSession {
  readonly queue = new MessageQueue<BridgeEvent>();
  readonly events = this.queue.generator();

  async send(message: UserPrompt): Promise<void> {
    this.queue.push({
      type: "run_started",
      sessionId: "ignored-by-session",
      runId: `run-${message.messageId}`,
      timestamp: "2026-04-30T00:00:00.000Z"
    });
    this.queue.push({
      type: "assistant_message",
      sessionId: "ignored-by-session",
      runId: `run-${message.messageId}`,
      text: `echo:${message.text}`,
      timestamp: "2026-04-30T00:00:00.000Z"
    });
  }

  async interrupt(): Promise<void> {}
  async close(): Promise<void> {
    this.queue.close();
  }
}

class FakeProvider implements AgentProvider {
  readonly name = "codex" as const;
  async start(_options: ProviderStartOptions): Promise<ProviderSession> {
    return new FakeProviderSession();
  }
}

const openServers: Array<{ close: () => Promise<unknown> }> = [];
after(async () => {
  await Promise.all(openServers.map((server) => server.close().catch(() => undefined)));
});

test("session routes create sessions and accept messages", async () => {
  const config = loadConfig({});
  const supervisor = new SessionSupervisor({ config, providers: [new FakeProvider()] });
  const server = buildServer(config, { supervisor });

  const createResponse = await server.inject({ method: "POST", url: "/v1/sessions", payload: { provider: "codex" } });
  assert.equal(createResponse.statusCode, 200);
  const created = createResponse.json() as { bridgeSessionId: string; provider: string; status: string };
  assert.equal(created.provider, "codex");
  assert.equal(created.status, "ready");

  const messageResponse = await server.inject({
    method: "POST",
    url: `/v1/sessions/${created.bridgeSessionId}/messages`,
    payload: { text: "hello", messageId: "msg-1" }
  });
  assert.equal(messageResponse.statusCode, 202);
  assert.deepEqual(messageResponse.json(), { accepted: true, runId: "run-msg-1" });

  await server.close();
});

test("SSE stream sends connected before replayed events with event ids", async () => {
  const config = loadConfig({});
  const supervisor = new SessionSupervisor({ config, providers: [new FakeProvider()] });
  const server = buildServer(config, { supervisor });
  openServers.push(server);
  await server.listen({ host: "127.0.0.1", port: 0 });
  const address = server.server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const createResponse = await fetch(`${baseUrl}/v1/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ provider: "codex" })
  });
  const created = (await createResponse.json()) as { bridgeSessionId: string };

  await fetch(`${baseUrl}/v1/sessions/${created.bridgeSessionId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "hello", messageId: "msg-1" })
  });

  const controller = new AbortController();
  const streamResponse = await fetch(`${baseUrl}/v1/sessions/${created.bridgeSessionId}/events/stream`, { signal: controller.signal });
  assert.equal(streamResponse.status, 200);
  assert.equal(streamResponse.headers.get("content-type")?.startsWith("text/event-stream"), true);

  const reader = streamResponse.body?.getReader();
  assert.ok(reader);
  let text = "";
  while (!text.includes("event: assistant_message")) {
    const chunk = await reader.read();
    assert.equal(chunk.done, false);
    text += new TextDecoder().decode(chunk.value);
  }
  controller.abort();

  assert.match(text, /event: connected/);
  assert.match(text, /id: connected/);
  assert.match(text, /event: session_started/);
  assert.match(text, /id: 1/);
  assert.match(text, /event: user_message/);
  assert.match(text, /event: assistant_message/);
});

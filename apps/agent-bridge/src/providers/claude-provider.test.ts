import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../config.js";
import type { BridgeEvent } from "../events/bridge-event.js";
import { ClaudeProvider, type ClaudeQueryFunction } from "./claude-provider.js";

async function collectUntil(events: AsyncIterable<BridgeEvent>, type: BridgeEvent["type"]): Promise<BridgeEvent[]> {
  const collected: BridgeEvent[] = [];
  for await (const event of events) {
    collected.push(event);
    if (event.type === type) break;
  }
  return collected;
}

test("starts Claude query with resume options and maps assistant messages", async () => {
  const calls: unknown[] = [];
  const query: ClaudeQueryFunction = async function* (request) {
    calls.push(request);
    yield { type: "system", session_id: "claude-session-1" };
    yield { type: "assistant", message: { content: [{ type: "text", text: "hello" }] } };
    yield { type: "result", subtype: "success" };
  };
  const provider = new ClaudeProvider({ query });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "claude",
    runnerMode: "claude_sdk",
    externalSessionId: "previous-session",
    config: loadConfig({ AGENT_BRIDGE_DEFAULT_MODEL: "claude-test" })
  });

  const collected = collectUntil(session.events, "complete");
  await session.send({ messageId: "msg-1", text: "hello" });

  const events = await collected;
  assert.equal(session.externalSessionId, "claude-session-1");
  assert.equal(events.some((event) => event.type === "assistant_message" && event.text === "hello"), true);
  assert.equal(events.at(-1)?.type, "complete");
  const call = calls[0] as { options?: { cwd?: string; resume?: string; model?: string; includePartialMessages?: boolean } };
  assert.equal(call.options?.cwd, "/workspace");
  assert.equal(call.options?.resume, "previous-session");
  assert.equal(call.options?.model, "claude-test");
  assert.equal(call.options?.includePartialMessages, true);
});

test("passes queued user prompts into Claude query prompt generator", async () => {
  let promptText = "";
  const query: ClaudeQueryFunction = async function* (request) {
    const iterator = request.prompt[Symbol.asyncIterator]();
    const next = await iterator.next();
    promptText = next.value;
    yield { type: "result", subtype: "success" };
  };
  const provider = new ClaudeProvider({ query });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "claude",
    runnerMode: "claude_sdk",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "make it nicer" });
  await collected;

  assert.equal(promptText, "make it nicer");
});

test("strips Claude raw tool result payload unless raw events are enabled", async () => {
  const query: ClaudeQueryFunction = async function* () {
    yield { type: "assistant", message: { content: [{ type: "tool_result", tool_use_id: "tool-1", content: "ok" }] } };
    yield { type: "result", subtype: "success" };
  };
  const provider = new ClaudeProvider({ query });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "claude",
    runnerMode: "claude_sdk",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "run a tool" });
  const events = await collected;
  const toolOutput = events.find((event) => event.type === "tool_output");
  assert.equal(toolOutput?.type, "tool_output");
  assert.equal(toolOutput.result.output, "ok");
  assert.equal(toolOutput.result.raw, undefined);
});

test("includes Claude raw tool result payload when raw events are enabled", async () => {
  const toolResultBlock = { type: "tool_result", tool_use_id: "tool-1", content: "ok" };
  const query: ClaudeQueryFunction = async function* () {
    yield { type: "assistant", message: { content: [toolResultBlock] } };
    yield { type: "result", subtype: "success" };
  };
  const provider = new ClaudeProvider({ query });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "claude",
    runnerMode: "claude_sdk",
    config: loadConfig({ AGENT_BRIDGE_INCLUDE_RAW_EVENTS: "true" })
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "run a tool" });
  const events = await collected;
  const toolOutput = events.find((event) => event.type === "tool_output");
  assert.equal(toolOutput?.type, "tool_output");
  assert.deepEqual(toolOutput.result.raw, toolResultBlock);
});

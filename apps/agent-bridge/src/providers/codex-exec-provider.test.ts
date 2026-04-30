import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { loadConfig } from "../config.js";
import type { BridgeEvent } from "../events/bridge-event.js";
import { CodexExecProvider } from "./codex-exec-provider.js";
import type { ChildProcessLike, ProcessRunner, SpawnOptions } from "./process-runner.js";

class FakeChildProcess extends EventEmitter implements ChildProcessLike {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  killed = false;

  kill(): boolean {
    this.killed = true;
    this.emit("close", 130, "SIGTERM");
    return true;
  }

  writeJson(value: unknown): void {
    this.stdout.write(`${JSON.stringify(value)}\n`);
  }

  close(code = 0): void {
    this.stdout.end();
    this.stderr.end();
    this.emit("close", code, null);
  }
}

class FakeRunner implements ProcessRunner {
  readonly calls: Array<{ command: string; args: string[]; options: SpawnOptions }> = [];
  readonly children: FakeChildProcess[] = [];

  spawn(command: string, args: string[], options: SpawnOptions): ChildProcessLike {
    this.calls.push({ command, args, options });
    const child = new FakeChildProcess();
    this.children.push(child);
    return child;
  }
}

async function collectUntil(events: AsyncIterable<BridgeEvent>, type: BridgeEvent["type"]): Promise<BridgeEvent[]> {
  const collected: BridgeEvent[] = [];
  for await (const event of events) {
    collected.push(event);
    if (event.type === type) break;
  }
  return collected;
}

test("spawns first codex exec turn in workspace cwd and maps JSONL output", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "build a page" });
  const child = runner.children[0];
  assert.ok(child);
  child.writeJson({ type: "session_started", session_id: "codex-session-1" });
  child.writeJson({ type: "assistant_message", text: "Working on it" });
  child.writeJson({ type: "complete" });
  child.close(0);

  assert.equal(runner.calls[0]?.command, "codex");
  assert.deepEqual(runner.calls[0]?.args, ["exec", "--json", "--skip-git-repo-check", "build a page"]);
  assert.equal(runner.calls[0]?.options.cwd, "/workspace");
  assert.deepEqual(runner.calls[0]?.options.stdio, ["ignore", "pipe", "pipe"]);
  const events = await collected;
  assert.equal(session.externalSessionId, "codex-session-1");
  assert.equal(events.some((event) => event.type === "assistant_message" && event.text === "Working on it"), true);
  assert.equal(events.at(-1)?.type, "complete");
});

test("spawns resume turns without passing unsupported cd option", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    externalSessionId: "codex-session-1",
    config: loadConfig({})
  });

  await session.send({ messageId: "msg-2", text: "continue" });

  assert.deepEqual(runner.calls[0]?.args, ["exec", "resume", "--json", "--skip-git-repo-check", "codex-session-1", "continue"]);
  assert.equal(runner.calls[0]?.args.includes("-C"), false);
  assert.equal(runner.calls[0]?.args.includes("--cd"), false);
  assert.equal(runner.calls[0]?.options.cwd, "/workspace");
  runner.children[0]?.close(0);
  await session.close();
});

test("passes configured model as explicit codex cli option", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({ AGENT_BRIDGE_DEFAULT_MODEL: "gpt5.4" })
  });

  await session.send({ messageId: "msg-1", text: "hello" });

  assert.deepEqual(runner.calls[0]?.args, ["exec", "--json", "--skip-git-repo-check", "-m", "gpt5.4", "hello"]);
  runner.children[0]?.close(0);
  await session.close();
});

test("passes configured model to codex resume turns", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    externalSessionId: "codex-session-1",
    config: loadConfig({ AGENT_BRIDGE_DEFAULT_MODEL: "gpt5.4" })
  });

  await session.send({ messageId: "msg-2", text: "continue" });

  assert.deepEqual(runner.calls[0]?.args, ["exec", "resume", "--json", "--skip-git-repo-check", "-m", "gpt5.4", "codex-session-1", "continue"]);
  runner.children[0]?.close(0);
  await session.close();
});

test("uses configured codex executable command when provided", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({ AGENT_BRIDGE_CODEX_COMMAND: "/opt/homebrew/bin/codex" })
  });

  await session.send({ messageId: "msg-1", text: "hello" });

  assert.equal(runner.calls[0]?.command, "/opt/homebrew/bin/codex");
  runner.children[0]?.close(0);
  await session.close();
});

test("maps command and file JSONL items into structured bridge events", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "run tests" });
  const child = runner.children[0];
  assert.ok(child);
  child.writeJson({ type: "tool_started", call_id: "tool-1", tool_name: "Bash", input: { command: "pnpm test" } });
  child.writeJson({ type: "tool_output", call_id: "tool-1", tool_name: "Bash", stdout: "ok", stderr: "", exit_code: 0, duration_ms: 12 });
  child.writeJson({ type: "file_changed", call_id: "tool-2", path: "src/App.tsx", change_type: "update", diff: "-old\n+new" });
  child.writeJson({ type: "complete" });
  child.close(0);

  const events = await collected;
  const toolOutput = events.find((event) => event.type === "tool_output");
  assert.equal(toolOutput?.type, "tool_output");
  assert.equal(toolOutput.toolCallId, "tool-1");
  assert.equal(toolOutput.result.stdout, "ok");
  assert.equal(toolOutput.result.exitCode, 0);
  assert.equal(toolOutput.result.raw, undefined);
  const fileChanged = events.find((event) => event.type === "file_changed");
  assert.equal(fileChanged?.type, "file_changed");
  assert.equal(fileChanged.path, "src/App.tsx");
  assert.equal(fileChanged.diffText, "-old\n+new");
});

test("maps current codex dotted JSONL event names", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "hello" });
  const child = runner.children[0];
  assert.ok(child);
  child.writeJson({ type: "thread.started", thread_id: "thread-1" });
  child.writeJson({ type: "turn.completed" });
  child.close(0);

  const events = await collected;
  assert.equal(session.externalSessionId, "thread-1");
  assert.equal(events.some((event) => event.type === "session_started" && event.externalSessionId === "thread-1"), true);
  assert.equal(events.at(-1)?.type, "complete");
});

test("maps codex turn failed payloads into bridge errors", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({})
  });
  const collected = collectUntil(session.events, "error");

  await session.send({ messageId: "msg-1", text: "hello" });
  const child = runner.children[0];
  assert.ok(child);
  child.writeJson({ type: "turn.failed", error: { message: "model unsupported" } });
  child.close(1);

  const events = await collected;
  const error = events.at(-1);
  assert.equal(error?.type, "error");
  assert.equal(error.message, "model unsupported");
});

test("includes raw codex payload only when raw events are enabled", async () => {
  const runner = new FakeRunner();
  const provider = new CodexExecProvider({ runner });
  const session = await provider.start({
    sessionId: "bridge-1",
    workspacePath: "/workspace",
    provider: "codex",
    runnerMode: "codex_exec_resume",
    config: loadConfig({ AGENT_BRIDGE_INCLUDE_RAW_EVENTS: "true" })
  });
  const collected = collectUntil(session.events, "complete");

  await session.send({ messageId: "msg-1", text: "run tests" });
  const child = runner.children[0];
  assert.ok(child);
  child.writeJson({ type: "tool_output", call_id: "tool-1", stdout: "ok" });
  child.writeJson({ type: "complete" });
  child.close(0);

  const events = await collected;
  const toolOutput = events.find((event) => event.type === "tool_output");
  assert.equal(toolOutput?.type, "tool_output");
  assert.deepEqual(toolOutput.result.raw, { type: "tool_output", call_id: "tool-1", stdout: "ok" });
});

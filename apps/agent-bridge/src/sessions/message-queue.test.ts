import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageQueue } from "./message-queue.js";

test("yields pushed user prompts to async consumers", async () => {
  const queue = new MessageQueue<{ text: string }>();
  const iterator = queue.generator()[Symbol.asyncIterator]();

  queue.push({ text: "hello" });
  const next = await iterator.next();

  assert.equal(next.done, false);
  assert.deepEqual(next.value, { text: "hello" });
});

test("completes async consumers when closed", async () => {
  const queue = new MessageQueue<{ text: string }>();
  const iterator = queue.generator()[Symbol.asyncIterator]();

  queue.close();
  const next = await iterator.next();

  assert.equal(next.done, true);
});

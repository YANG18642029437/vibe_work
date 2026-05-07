import { describe, expect, it } from "vitest";
import { MessageQueue } from "../src/sessions/message-queue";

describe("MessageQueue", () => {
  it("delivers a pushed message to a waiting generator", async () => {
    const queue = new MessageQueue<string>();
    const iterator = queue.generator();
    const pending = iterator.next();

    queue.push("hello");

    await expect(pending).resolves.toEqual({ value: "hello", done: false });
  });

  it("ends the generator after close", async () => {
    const queue = new MessageQueue<string>();
    const iterator = queue.generator();
    queue.close("done");

    await expect(iterator.next()).resolves.toEqual({ value: undefined, done: true });
  });
});

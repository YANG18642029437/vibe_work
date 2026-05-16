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

  it("removes a queued item before it is consumed", () => {
    const queue = new MessageQueue<{ runId: string }>();
    queue.push({ runId: "run_a" });
    queue.push({ runId: "run_b" });

    expect(queue.remove((item) => item.runId === "run_a")).toEqual({ runId: "run_a" });
    expect(queue.snapshot()).toEqual([{ runId: "run_b" }]);
    expect(queue.size()).toBe(1);
  });
});

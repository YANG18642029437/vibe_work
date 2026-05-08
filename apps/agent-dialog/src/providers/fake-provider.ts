import { createEvent } from "../events/agent-event";
import type { ProviderAdapter, ProviderUserMessage } from "./provider-adapter";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class FakeProvider implements ProviderAdapter {
  name = "fake" as const;
  runnerMode = "fake" as const;

  async *run(input: ProviderUserMessage) {
    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "turn.started",
      payload: {
        messageId: input.messageId
      }
    });

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "message.user",
      payload: {
        messageId: input.messageId,
        text: input.text
      }
    });

    await delay(20);

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "assistant.delta",
      payload: {
        text: "收到，我会按当前项目上下文处理："
      }
    });

    await delay(20);

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "assistant.message",
      payload: {
        text: `Fake provider 已接收请求：「${input.text}」。`
      }
    });

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "turn.completed",
      payload: {
        status: "completed"
      }
    });
  }
}

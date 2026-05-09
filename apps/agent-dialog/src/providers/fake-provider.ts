import { createEvent } from "../events/agent-event";
import type { ProviderAdapter, ProviderUserMessage } from "./provider-adapter";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class FakeProvider implements ProviderAdapter {
  name = "fake" as const;
  runnerMode = "fake" as const;

  async *run(input: ProviderUserMessage) {
    if (input.abortSignal?.aborted) {
      return;
    }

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

    if (input.text.includes("/approve-demo")) {
      yield createEvent({
        sessionId: input.sessionId,
        runId: input.runId,
        type: "approval.requested",
        payload: {
          approvalId: `appr_${input.runId}`,
          title: "需要确认",
          body: "是否允许继续执行 /approve-demo 流程"
        }
      });
      return;
    }

    await abortableDelay(20, input.abortSignal);
    if (input.abortSignal?.aborted) {
      return;
    }

    yield createEvent({
      sessionId: input.sessionId,
      runId: input.runId,
      type: "assistant.delta",
      payload: {
        text: "收到，我会按当前项目上下文处理："
      }
    });

    await abortableDelay(20, input.abortSignal);
    if (input.abortSignal?.aborted) {
      return;
    }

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

async function abortableDelay(ms: number, signal?: AbortSignal) {
  if (!signal) {
    await delay(ms);
    return;
  }
  if (signal.aborted) {
    return;
  }
  await Promise.race([
    delay(ms),
    new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    })
  ]);
}

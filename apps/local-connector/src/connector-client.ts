import WebSocket from "ws";
import { z } from "zod";
import { runHttpRequest } from "./http-runner";

const requestFrameSchema = z.object({
  type: z.literal("http_request"),
  requestId: z.string(),
  method: z.string(),
  url: z.string(),
  headers: z.record(z.string(), z.string()).optional(),
  bodyBase64: z.string().optional(),
  timeoutMs: z.number().optional()
});

export function connectLocalConnector(input: { websocketUrl: string }) {
  const socket = new WebSocket(input.websocketUrl);
  socket.on("open", () => {
    console.log("status: connected");
  });
  socket.on("message", async (data) => {
    const frame = requestFrameSchema.safeParse(JSON.parse(data.toString()));
    if (!frame.success) {
      return;
    }
    try {
      const response = await runHttpRequest(frame.data);
      socket.send(JSON.stringify(response));
      console.log(`${frame.data.method} ${new URL(frame.data.url).pathname} -> ${response.status} ${response.durationMs}ms`);
    } catch (error) {
      socket.send(JSON.stringify({
        type: "http_response",
        requestId: frame.data.requestId,
        status: 0,
        headers: {},
        durationMs: 0,
        errorType: error instanceof Error ? error.message : "REQUEST_FAILED"
      }));
    }
  });
  socket.on("close", () => {
    console.log("status: disconnected");
  });
  return socket;
}

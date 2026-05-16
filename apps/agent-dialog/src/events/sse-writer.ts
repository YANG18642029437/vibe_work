import type { ServerResponse } from "node:http";
import type { AgentEventEnvelope } from "./agent-event";

export function writeSseHeaders(response: ServerResponse): void {
  response.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
    "access-control-allow-origin": "*"
  });
}

export function writeSseEvent(response: ServerResponse, event: AgentEventEnvelope): void {
  response.write(`id: ${event.seq}\n`);
  response.write(`event: ${event.type}\n`);
  response.write(`data: ${JSON.stringify(event)}\n\n`);
}

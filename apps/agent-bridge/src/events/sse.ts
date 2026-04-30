import type { FastifyReply } from "fastify";

export function prepareSse(reply: FastifyReply): void {
  reply.raw.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no"
  });
}

export function writeSse(reply: FastifyReply, eventName: string, data: unknown, id?: string): void {
  if (id) reply.raw.write(`id: ${id}\n`);
  reply.raw.write(`event: ${eventName}\n`);
  reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

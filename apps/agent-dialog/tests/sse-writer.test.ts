import { describe, expect, it } from "vitest";
import { Writable } from "node:stream";
import { writeSseHeaders } from "../src/events/sse-writer";

describe("writeSseHeaders", () => {
  it("sets CORS headers for browser EventSource access", () => {
    const response = new FakeResponse();

    writeSseHeaders(response as never);

    expect(response.statusCode).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe("*");
    expect(response.headers["content-type"]).toBe("text/event-stream; charset=utf-8");
  });
});

class FakeResponse extends Writable {
  statusCode?: number;
  headers: Record<string, string> = {};

  writeHead(statusCode: number, headers: Record<string, string>) {
    this.statusCode = statusCode;
    this.headers = headers;
    return this;
  }

  _write(_chunk: unknown, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    callback();
  }
}

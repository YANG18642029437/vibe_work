import { randomUUID } from "node:crypto";

interface ConnectorSocket {
  readonly readyState: number;
  readonly OPEN: number;
  send(data: string): void;
  on(event: "message", callback: (data: unknown) => void): void;
  on(event: "close", callback: () => void): void;
}

export interface LocalIntranetRelayRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  bodyBase64?: string;
  timeoutMs?: number;
}

export interface LocalIntranetRelayResponse {
  requestId: string;
  status: number;
  headers: Record<string, string>;
  bodyBase64?: string;
  durationMs: number;
}

export class LocalIntranetConnectorManager {
  private readonly sockets = new Map<string, ConnectorSocket>();
  private readonly pending = new Map<string, {
    resolve: (response: LocalIntranetRelayResponse) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }>();

  connected(sessionId: string): boolean {
    const socket = this.sockets.get(sessionId);
    return Boolean(socket && socket.readyState === socket.OPEN);
  }

  attach(sessionId: string, socket: ConnectorSocket): void {
    this.sockets.set(sessionId, socket);
    socket.on("message", (data) => this.handleMessage(String(data)));
    socket.on("close", () => {
      if (this.sockets.get(sessionId) === socket) {
        this.sockets.delete(sessionId);
      }
    });
  }

  async relay(sessionId: string, request: LocalIntranetRelayRequest): Promise<LocalIntranetRelayResponse> {
    const socket = this.sockets.get(sessionId);
    if (!socket || socket.readyState !== socket.OPEN) {
      throw new Error("CONNECTOR_NOT_CONNECTED");
    }
    const requestId = `req_${randomUUID()}`;
    const timeoutMs = request.timeoutMs ?? 10_000;
    const responsePromise = new Promise<LocalIntranetRelayResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error("CONNECTOR_REQUEST_TIMEOUT"));
      }, timeoutMs);
      this.pending.set(requestId, { resolve, reject, timeout });
    });
    socket.send(JSON.stringify({ type: "http_request", requestId, ...request, timeoutMs }));
    return responsePromise;
  }

  private handleMessage(raw: string): void {
    const frame = JSON.parse(raw) as Partial<LocalIntranetRelayResponse> & { type?: string };
    if (frame.type !== "http_response" || !frame.requestId) {
      return;
    }
    const pending = this.pending.get(frame.requestId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeout);
    this.pending.delete(frame.requestId);
    pending.resolve({
      requestId: frame.requestId,
      status: Number(frame.status ?? 0),
      headers: frame.headers ?? {},
      bodyBase64: frame.bodyBase64,
      durationMs: Number(frame.durationMs ?? 0)
    });
  }
}

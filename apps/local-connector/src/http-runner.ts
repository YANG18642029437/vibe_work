export interface ConnectorHttpRequest {
  requestId: string;
  method: string;
  url: string;
  headers?: Record<string, string>;
  bodyBase64?: string;
  timeoutMs?: number;
}

export interface ConnectorHttpResponse {
  type: "http_response";
  requestId: string;
  status: number;
  headers: Record<string, string>;
  bodyBase64?: string;
  durationMs: number;
}

const MAX_RESPONSE_BYTES = 1024 * 1024;

export async function runHttpRequest(input: ConnectorHttpRequest): Promise<ConnectorHttpResponse> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const response = await fetch(input.url, {
      method: input.method,
      headers: input.headers,
      body: input.bodyBase64 ? Buffer.from(input.bodyBase64, "base64") : undefined,
      signal: controller.signal
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const limited = bytes.subarray(0, MAX_RESPONSE_BYTES);
    return {
      type: "http_response",
      requestId: input.requestId,
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      bodyBase64: limited.toString("base64"),
      durationMs: Date.now() - startedAt
    };
  } finally {
    clearTimeout(timeout);
  }
}

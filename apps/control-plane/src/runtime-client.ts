import { AppError } from "./errors.js";

const withTimeout = async (input: RequestInfo | URL, init: RequestInit, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AppError("RUNTIME_AGENT_TIMEOUT", `runtime-agent request timeout (${timeoutMs}ms)`, 504);
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
  }
};

const parseResponse = async <T>(response: Response): Promise<T> => {
  const text = await response.text();
  const payload = text.length > 0 ? JSON.parse(text) : {};
  if (!response.ok) {
    const code = payload?.error?.code ?? "RUNTIME_AGENT_ERROR";
    const message = payload?.error?.message ?? response.statusText;
    throw new AppError(code, message, response.status);
  }
  return payload as T;
};

export interface RuntimeRequestOptions {
  method: "GET" | "POST";
  timeoutMs?: number;
  body?: unknown;
}

export const callRuntime = async <T>(
  baseUrl: string,
  path: string,
  options: RuntimeRequestOptions
): Promise<T> => {
  const response = await withTimeout(
    `${baseUrl}${path}`,
    {
      method: options.method,
      headers: {
        "content-type": "application/json"
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    },
    options.timeoutMs ?? 15_000
  );
  return parseResponse<T>(response);
};

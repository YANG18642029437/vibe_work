const SENSITIVE_HEADER_NAMES = new Set(["authorization", "cookie", "proxy-authorization", "x-api-key"]);

export function redactHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  if (!headers) {
    return {};
  }
  return Object.fromEntries(Object.entries(headers).map(([key, value]) => [
    key,
    SENSITIVE_HEADER_NAMES.has(key.toLowerCase()) ? "<redacted>" : value
  ]));
}

import type { LocalIntranetAllowlistEntry } from "./local-intranet-types";

const BLOCKED_HOSTS = new Set(["127.0.0.1", "localhost", "0.0.0.0", "169.254.169.254"]);

export type LocalIntranetPolicyResult =
  | { allowed: true; entryId: string }
  | { allowed: false; reason: "INVALID_URL" | "SENSITIVE_HOST_BLOCKED" | "METHOD_NOT_ALLOWED" | "URL_NOT_ALLOWED" };

export function assertLocalIntranetRequestAllowed(input: {
  allowlist: LocalIntranetAllowlistEntry[];
  method: string;
  url: string;
}): LocalIntranetPolicyResult {
  let parsed: URL;
  try {
    parsed = new URL(input.url);
  } catch {
    return { allowed: false, reason: "INVALID_URL" };
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host)) {
    return { allowed: false, reason: "SENSITIVE_HOST_BLOCKED" };
  }
  const method = input.method.toUpperCase();
  const urlPort = Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80));
  for (const entry of input.allowlist) {
    if (entry.protocol !== parsed.protocol.replace(":", "")) continue;
    if (entry.host.toLowerCase() !== host) continue;
    if (entry.port !== urlPort) continue;
    if (!parsed.pathname.startsWith(entry.pathPrefix)) continue;
    if (!entry.methods.map((item) => item.toUpperCase()).includes(method)) {
      return { allowed: false, reason: "METHOD_NOT_ALLOWED" };
    }
    return { allowed: true, entryId: entry.id };
  }
  return { allowed: false, reason: "URL_NOT_ALLOWED" };
}

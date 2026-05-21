import { connectLocalConnector } from "./connector-client";

const args = new Map<string, string>();
for (let index = 2; index < process.argv.length; index += 2) {
  const key = process.argv[index]?.replace(/^--/, "");
  const value = process.argv[index + 1];
  if (key && value) args.set(key, value);
}

const websocketUrl = args.get("websocket-url");
if (!websocketUrl) {
  console.error("Usage: pnpm --dir apps/local-connector dev -- --websocket-url ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>");
  process.exit(1);
}

console.log("Vibe Work Local Connector");
connectLocalConnector({ websocketUrl });

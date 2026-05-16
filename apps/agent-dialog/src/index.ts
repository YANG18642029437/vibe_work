import { loadConfig, summarizeGatewayConfig } from "./config";
import { buildServer } from "./server";

const config = loadConfig();
const gatewaySummary = summarizeGatewayConfig(config.gateway);
console.info("[agent-dialog] gateway config loaded", {
  ...gatewaySummary,
  hasApiKey: gatewaySummary.hasApiKey ? "set" : "unset",
  hasAnthropicAuthToken: gatewaySummary.hasAnthropicAuthToken ? "set" : "unset"
});
const app = await buildServer({
  token: config.token,
  gateway: config.gateway,
  callback: config.callback,
  controlPlane: config.controlPlane,
  activeRunTimeoutMs: config.activeRunTimeoutMs
});

await app.listen({
  host: config.host,
  port: config.port
});

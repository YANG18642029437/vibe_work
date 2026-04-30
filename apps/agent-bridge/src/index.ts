import { loadConfig } from "./config.js";
import { CodexExecProvider } from "./providers/codex-exec-provider.js";
import { ClaudeProvider } from "./providers/claude-provider.js";
import { buildServer } from "./server.js";
import { SessionSupervisor } from "./sessions/session-supervisor.js";

const config = loadConfig();
const supervisor = new SessionSupervisor({
  config,
  providers: [new CodexExecProvider(), new ClaudeProvider()]
});
const server = buildServer(config, { supervisor });

const shutdown = async () => {
  await supervisor.closeAll().catch((error) => server.log.error(error));
  await server.close().catch((error) => server.log.error(error));
};

process.once("SIGINT", () => {
  void shutdown().finally(() => process.exit(0));
});
process.once("SIGTERM", () => {
  void shutdown().finally(() => process.exit(0));
});

try {
  await server.listen({ host: config.host, port: config.port });
} catch (error) {
  server.log.error(error);
  process.exit(1);
}

import { buildConfig } from "./config.js";
import { buildServer } from "./server.js";

const bootstrap = async (): Promise<void> => {
  const config = buildConfig();
  const server = buildServer(config);
  await server.listen({ host: config.host, port: config.port });
  server.log.info(
    {
      host: config.host,
      port: config.port,
      mode: config.mode,
      provider: config.provider,
      model: config.model
    },
    "pi-agent started"
  );
};

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

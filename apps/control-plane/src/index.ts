import { loadConfig } from "./config.js";
import { buildServer } from "./server.js";

const bootstrap = async (): Promise<void> => {
  const config = loadConfig();
  const server = buildServer(config);

  await server.listen({
    host: config.host,
    port: config.port
  });

  server.log.info(
    {
      host: config.host,
      port: config.port,
      namespace: config.namespace,
      runtimeImage: config.defaultRuntimeImage
    },
    "control-plane started"
  );
};

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});

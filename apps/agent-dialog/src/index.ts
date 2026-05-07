import { loadConfig } from "./config";
import { buildServer } from "./server";

const config = loadConfig();
const app = await buildServer({
  token: config.token
});

await app.listen({
  host: config.host,
  port: config.port
});

import type { AgentDialogGatewayConfig } from "./config";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerProviderRoutes } from "./routes/provider-routes";
import { registerSessionRoutes } from "./routes/session-routes";
import { registerUploadRoutes } from "./routes/upload-routes";
import { SessionSupervisor } from "./sessions/session-supervisor";
import { MAX_UPLOAD_FILE_BYTES } from "./uploads/uploaded-file";

export interface BuildServerOptions {
  token?: string;
  supervisor?: SessionSupervisor;
  gateway?: AgentDialogGatewayConfig;
  activeRunTimeoutMs?: number;
}

export async function buildServer(options: BuildServerOptions = {}) {
  const app = Fastify({
    logger: true
  });
  const supervisor = options.supervisor ?? new SessionSupervisor({
    gateway: options.gateway,
    activeRunTimeoutMs: options.activeRunTimeoutMs
  });

  await app.register(cors, {
    origin: true
  });
  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_FILE_BYTES,
      files: 5
    }
  });
  await registerHealthRoutes(app);
  await registerProviderRoutes(app, {
    gateway: options.gateway
  });
  await registerUploadRoutes(app, {
    supervisor
  });
  await registerSessionRoutes(app, {
    supervisor,
    token: options.token,
    gateway: options.gateway
  });

  return app;
}

import type { AgentDialogControlPlaneConfig, AgentDialogGatewayConfig } from "./config";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import type { ControlPlaneCallbackConfig } from "./control-plane/control-plane-callback-client";
import { registerHealthRoutes } from "./routes/health-routes";
import { registerProviderRoutes } from "./routes/provider-routes";
import { registerRunProfileRoutes } from "./routes/run-profile-routes";
import { registerRuntimeConfigRoutes } from "./routes/runtime-config-routes";
import { registerSessionRoutes } from "./routes/session-routes";
import { registerSkillRoutes } from "./routes/skill-routes";
import { registerSkillToolRoutes } from "./routes/skill-tool-routes";
import { registerLocalIntranetRoutes } from "./routes/local-intranet-routes";
import { registerUploadRoutes } from "./routes/upload-routes";
import { SessionSupervisor } from "./sessions/session-supervisor";
import { LocalIntranetConnectorManager } from "./local-intranet/local-intranet-connector-manager";
import { ControlPlaneSkillClient } from "./skills/control-plane-skill-client";
import type { ControlPlaneLocalIntranetClient } from "./skills/control-plane-skill-client";
import { DefaultAgentSkillService, type AgentSkillService } from "./skills/skill-service";
import { TerminalManager } from "./terminal/terminal-manager";
import { MAX_UPLOAD_FILE_BYTES } from "./uploads/uploaded-file";
import { RunProfileProcessManager } from "./run-profiles/run-profile-process-manager";

export interface BuildServerOptions {
  token?: string;
  supervisor?: SessionSupervisor;
  gateway?: AgentDialogGatewayConfig;
  callback?: ControlPlaneCallbackConfig;
  controlPlane?: AgentDialogControlPlaneConfig;
  skillService?: AgentSkillService;
  localIntranetControlPlane?: ControlPlaneLocalIntranetClient;
  runProfileProcessManager?: RunProfileProcessManager;
  localIntranetConnectorManager?: LocalIntranetConnectorManager;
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
  const terminalManager = new TerminalManager();
  const runProfileProcessManager = options.runProfileProcessManager ?? new RunProfileProcessManager();
  const localIntranetConnectorManager = options.localIntranetConnectorManager ?? new LocalIntranetConnectorManager();
  const controlPlaneClient = new ControlPlaneSkillClient(options.controlPlane ?? { timeoutMs: 10_000 });
  const skillService = options.skillService ?? new DefaultAgentSkillService(
    controlPlaneClient,
    options.callback
  );

  await app.register(cors, {
    origin: true
  });
  await app.register(multipart, {
    limits: {
      fileSize: MAX_UPLOAD_FILE_BYTES,
      files: 5
    }
  });
  await app.register(websocket);
  await registerHealthRoutes(app);
  await registerProviderRoutes(app, {
    gateway: options.gateway
  });
  await registerUploadRoutes(app, {
    supervisor
  });
  await registerSessionRoutes(app, {
    supervisor,
    terminalManager,
    token: options.token,
    gateway: options.gateway
  });
  await registerRuntimeConfigRoutes(app, {
    supervisor,
    callback: options.callback
  });
  await registerRunProfileRoutes(app, {
    supervisor,
    processManager: runProfileProcessManager
  });
  await registerSkillRoutes(app, {
    supervisor,
    skillService
  });
  await registerSkillToolRoutes(app, {
    supervisor,
    connectorManager: localIntranetConnectorManager
  });
  await registerLocalIntranetRoutes(app, {
    supervisor,
    connectorManager: localIntranetConnectorManager,
    controlPlane: options.localIntranetControlPlane ?? controlPlaneClient
  });

  return app;
}

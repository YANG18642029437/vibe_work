import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { assertLocalIntranetRequestAllowed } from "../local-intranet/local-intranet-policy";
import { LocalIntranetStore } from "../local-intranet/local-intranet-store";
import type { LocalIntranetConnectorManager } from "../local-intranet/local-intranet-connector-manager";
import type { SessionSupervisor } from "../sessions/session-supervisor";
import { SkillRegistryStore } from "../skills/skill-registry-store";

const paramsSchema = z.object({
  sessionId: z.string().min(1),
  skillCode: z.string().min(1),
  toolName: z.string().min(1)
});

const toolManifestSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1),
  handler: z.string().min(1)
});

const localHttpRequestSchema = z.object({
  method: z.string().min(1),
  url: z.string().min(1),
  headers: z.record(z.string(), z.string()).optional(),
  bodyBase64: z.string().optional(),
  timeoutMs: z.number().int().min(100).max(30_000).optional()
});

export async function registerSkillToolRoutes(
  app: FastifyInstance,
  options: { supervisor: SessionSupervisor; connectorManager: LocalIntranetConnectorManager }
) {
  app.post("/v1/sessions/:sessionId/skills/:skillCode/tools/:toolName/invoke", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const installed = await new SkillRegistryStore(process.view.stateRoot).list();
      const skill = installed.find((item) => item.skillCode === params.skillCode);
      if (!skill) {
        return reply.code(404).send({ error: { code: "SKILL_NOT_INSTALLED", message: "skill is not installed" } });
      }

      const manifest = await readSkillToolManifest(process.view.workspacePath, skill.installPath, params.toolName);
      if (manifest.name !== params.toolName) {
        return reply.code(400).send({ error: { code: "SKILL_TOOL_NAME_MISMATCH", message: "skill tool name mismatch" } });
      }

      if (manifest.handler !== "local-intranet.request") {
        return reply.code(400).send({ error: { code: "UNSUPPORTED_SKILL_TOOL_HANDLER", message: manifest.handler } });
      }
      if (params.skillCode !== "vibe-work-local-intranet" || params.toolName !== "local_http_request") {
        return reply.code(404).send({ error: { code: "SKILL_TOOL_NOT_FOUND", message: "skill tool not found" } });
      }

      const body = localHttpRequestSchema.parse(request.body);
      const store = new LocalIntranetStore(process.view.stateRoot);
      const config = await store.readConfig();
      const policy = assertLocalIntranetRequestAllowed({ allowlist: config.allowlist, method: body.method, url: body.url });
      if (!policy.allowed) {
        return reply.code(403).send({ error: { code: policy.reason, message: policy.reason } });
      }

      const response = await options.connectorManager.relay(params.sessionId, body);
      await store.appendRequestLog({
        requestId: response.requestId,
        time: new Date().toISOString(),
        method: body.method.toUpperCase(),
        url: body.url,
        status: response.status,
        durationMs: response.durationMs,
        source: "ai"
      });
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : "SKILL_TOOL_INVOKE_FAILED";
      const status = statusForSkillToolError(message);
      return reply.code(status).send({ error: { code: message, message } });
    }
  });
}

async function readSkillToolManifest(workspacePath: string, installPath: string, toolName: string) {
  const skillRoot = resolve(workspacePath, installPath);
  assertInside(resolve(workspacePath, ".skills"), skillRoot);
  const manifestPath = resolve(skillRoot, "tools", `${toolName}.json`);
  assertInside(skillRoot, manifestPath);
  try {
    return toolManifestSchema.parse(JSON.parse(await readFile(manifestPath, "utf8")));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new Error("SKILL_TOOL_NOT_FOUND");
    }
    throw error;
  }
}

function statusForSkillToolError(message: string) {
  if (message === "SESSION_NOT_FOUND" || message === "SKILL_TOOL_NOT_FOUND") {
    return 404;
  }
  if (message === "CONNECTOR_NOT_CONNECTED") {
    return 409;
  }
  if (message === "CONNECTOR_REQUEST_TIMEOUT") {
    return 504;
  }
  return 400;
}

function assertInside(root: string, target: string): void {
  if (target !== root && !target.startsWith(`${root}/`)) {
    throw new Error("UNSAFE_SKILL_TOOL_PATH");
  }
}

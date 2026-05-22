import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LocalIntranetConnectorManager } from "../../src/local-intranet/local-intranet-connector-manager";
import { buildServer } from "../../src/server";
import { SkillRegistryStore } from "../../src/skills/skill-registry-store";

describe("local intranet routes", () => {
  it("returns disabled state for a session without config", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-routes-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const response = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/local-intranet` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        sessionId,
        status: "disabled",
        allowlist: [],
        requests: [],
        guide: { source: "fallback" }
      });
      const guideText = JSON.stringify(response.json().guide);
      expect(guideText).not.toContain("cargo");
      expect(guideText).not.toContain("apps/vibe-work-cli");
    } finally {
      await app.close();
    }
  });

  it("returns CLI download catalog from control-plane config", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-downloads-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer({
      localIntranetControlPlane: {
        isConfigured: () => true,
        getLocalIntranetConfig: async () => ({
          cliDownloads: {
            downloadBaseUrl: "https://cdn.test.local/vibe-work-cli/0.1.3",
            downloads: [{
              platform: "windows-amd64",
              label: "Windows x64",
              fileName: "vibe-work-windows-amd64.exe",
              url: "https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-windows-amd64.exe"
            }]
          }
        })
      }
    });
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const response = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/local-intranet` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        cliDownloads: {
          downloadBaseUrl: "https://cdn.test.local/vibe-work-cli/0.1.3",
          downloads: [{
            platform: "windows-amd64",
            url: "https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-windows-amd64.exe"
          }]
        }
      });
    } finally {
      await app.close();
    }
  });

  it("returns CLI guide initialized from the installed skill", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-guide-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(join(workspaceDir, ".skills", "vibe-work-local-intranet", "references"), { recursive: true });
    writeFileSync(
      join(workspaceDir, ".skills", "vibe-work-local-intranet", "references", "cli-guide.json"),
      JSON.stringify({
        schemaVersion: 1,
        cliInstall: {
          title: "测试 CLI 安装指引",
          description: "从 Skill 初始化安装说明。",
          steps: ["下载对应系统的 vibe-work CLI", "放入 PATH"],
          commands: ["vibe-work --help"]
        },
        usage: {
          title: "测试使用指引",
          description: "从 Skill 初始化使用说明。",
          steps: ["生成 Lease", "启动 CLI"],
          commands: ["vibe-work local-intranet connect --websocket-url \"<ws-url>\""]
        }
      }),
      "utf8"
    );
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const response = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/local-intranet` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        guide: {
          schemaVersion: 1,
          source: "skill",
          cliInstall: {
            title: "测试 CLI 安装指引",
            commands: ["vibe-work --help"]
          },
          usage: {
            title: "测试使用指引",
            commands: ["vibe-work local-intranet connect --websocket-url \"<ws-url>\""]
          }
        }
      });
    } finally {
      await app.close();
    }
  });

  it("saves allowlist and creates a waiting lease", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-lease-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      const allowlist = [{
        id: "orders",
        protocol: "https",
        host: "dev-api.internal",
        port: 443,
        pathPrefix: "/api/orders",
        methods: ["GET"]
      }];

      const put = await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
        payload: { allowlist }
      });
      expect(put.statusCode).toBe(200);
      expect(put.json()).toMatchObject({ status: "waiting", allowlist });

      const lease = await app.inject({ method: "POST", url: `/v1/sessions/${sessionId}/local-intranet/leases` });
      expect(lease.statusCode).toBe(200);
      expect(lease.json().pairingCode).toBeUndefined();
      expect(lease.json().webSocketPath).toMatch(new RegExp(`^/v1/sessions/${sessionId}/local-intranet/connect\\?leaseToken=`));
      expect(lease.json().status).toBe("waiting");
    } finally {
      await app.close();
    }
  });

  it("reports connected status when the connector manager has an open socket", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-connected-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const connectorManager = new LocalIntranetConnectorManager();
    const app = await buildServer({ localIntranetConnectorManager: connectorManager });
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      await app.inject({ method: "POST", url: `/v1/sessions/${sessionId}/local-intranet/leases` });
      connectorManager.attach(sessionId, fakeOpenSocket());

      const response = await app.inject({ method: "GET", url: `/v1/sessions/${sessionId}/local-intranet` });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "connected",
        connectorName: "vibe-work CLI"
      });
    } finally {
      await app.close();
    }
  });

  it("rejects test requests when connector is not connected", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-test-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
        payload: {
          allowlist: [{
            id: "orders",
            protocol: "https",
            host: "dev-api.internal",
            port: 443,
            pathPrefix: "/api/orders",
            methods: ["GET"]
          }]
        }
      });

      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/local-intranet/test`,
        payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "CONNECTOR_NOT_CONNECTED" } });
    } finally {
      await app.close();
    }
  });

  it("returns connector missing for AI request relay when no connector is connected", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-request-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));
      await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
        payload: {
          allowlist: [{
            id: "orders",
            protocol: "https",
            host: "dev-api.internal",
            port: 443,
            pathPrefix: "/api/orders",
            methods: ["GET"]
          }]
        }
      });

      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/local-intranet/requests`,
        payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "CONNECTOR_NOT_CONNECTED" } });
    } finally {
      await app.close();
    }
  });

  it("invokes local_http_request from the installed local intranet skill", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-skill-tool-"));
    const workspaceDir = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(join(workspaceDir, ".skills", "vibe-work-local-intranet", "tools"), { recursive: true });
    writeFileSync(
      join(workspaceDir, ".skills", "vibe-work-local-intranet", "tools", "local_http_request.json"),
      JSON.stringify({
        schemaVersion: 1,
        name: "local_http_request",
        handler: "local-intranet.request"
      }),
      "utf8"
    );
    await installLocalIntranetSkill(stateRoot);
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, stateRoot);
      await app.inject({
        method: "PUT",
        url: `/v1/sessions/${sessionId}/local-intranet/allowlist`,
        payload: {
          allowlist: [{
            id: "orders",
            protocol: "https",
            host: "dev-api.internal",
            port: 443,
            pathPrefix: "/api/orders",
            methods: ["GET"]
          }]
        }
      });

      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/skills/vibe-work-local-intranet/tools/local_http_request/invoke`,
        payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
      });

      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({ error: { code: "CONNECTOR_NOT_CONNECTED" } });
    } finally {
      await app.close();
    }
  });

  it("rejects local_http_request when the skill is not installed", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "local-intranet-skill-tool-missing-"));
    const workspaceDir = join(sandboxDir, "workspace");
    mkdirSync(workspaceDir, { recursive: true });
    const app = await buildServer();
    try {
      const sessionId = await createFakeSession(app, workspaceDir, join(sandboxDir, ".agent-state"));

      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/skills/vibe-work-local-intranet/tools/local_http_request/invoke`,
        payload: { method: "GET", url: "https://dev-api.internal/api/orders/1" }
      });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({ error: { code: "SKILL_NOT_INSTALLED" } });
    } finally {
      await app.close();
    }
  });
});

async function createFakeSession(
  app: Awaited<ReturnType<typeof buildServer>>,
  workspacePath: string,
  stateRoot: string
): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: {
      projectId: "project_local_intranet",
      agentSessionId: "as_local_intranet",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      defaults: { model: "default", permissionMode: "acceptEdits", thinkingEnabled: true }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId;
}

function fakeOpenSocket() {
  return {
    readyState: 1,
    OPEN: 1,
    send: () => undefined,
    on: () => undefined
  };
}

async function installLocalIntranetSkill(stateRoot: string): Promise<void> {
  await new SkillRegistryStore(stateRoot).upsert({
    artifactId: 1010,
    skillCode: "vibe-work-local-intranet",
    displayName: "本机内网访问",
    description: "配置和使用用户电脑可访问的内网 HTTP API",
    sourceType: "official",
    source: "control_plane",
    category: { categoryCode: "integration_service", displayName: "集成服务" },
    versionName: "0.1.10",
    sha256: "sha256",
    installPath: ".skills/vibe-work-local-intranet",
    entryPath: ".skills/vibe-work-local-intranet/SKILL.md",
    installedAt: "2026-05-22T00:00:00.000Z"
  });
}

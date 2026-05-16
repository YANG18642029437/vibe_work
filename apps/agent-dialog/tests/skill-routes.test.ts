import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";
import type { AgentSkillService } from "../src/skills/skill-service";

describe("skill routes", () => {
  it("returns an unconfigured catalog when control-plane is absent", async () => {
    const app = await buildServer();
    try {
      const response = await app.inject({
        method: "GET",
        url: "/v1/skills"
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        source: "unconfigured",
        skills: []
      });
    } finally {
      await app.close();
    }
  });

  it("installs a skill through the session scoped route", async () => {
    const sandboxDir = mkdtempSync(join(tmpdir(), "skill-route-install-"));
    const workspacePath = join(sandboxDir, "workspace");
    const stateRoot = join(sandboxDir, ".agent-state");
    mkdirSync(workspacePath, { recursive: true });
    const skillService: AgentSkillService = {
      listAvailableSkills: async () => ({
        source: "control_plane",
        skills: []
      }),
      installSkill: async ({ sessionId, skillCode }) => ({
        sessionId,
        installed: {
          skillCode,
          displayName: "Project Memory Manager",
          description: "维护项目记忆文档的官方 Skill",
          sourceType: "official",
          category: {
            categoryCode: "development_feature",
            displayName: "开发功能"
          },
          versionName: "0.1.0",
          artifactId: 1001,
          sha256: "a".repeat(64),
          installPath: ".skills/project-memory-manager",
          entryPath: ".skills/project-memory-manager/SKILL.md",
          source: "control_plane",
          installedAt: "2026-05-15T00:00:00.000Z"
        },
        runtimeConfigs: []
      })
    };
    const app = await buildServer({ skillService });
    try {
      const sessionId = await createFakeSession(app, workspacePath, stateRoot);
      const response = await app.inject({
        method: "POST",
        url: `/v1/sessions/${sessionId}/skills/project-memory-manager/install`,
        payload: {}
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        sessionId,
        installed: {
          skillCode: "project-memory-manager",
          installPath: ".skills/project-memory-manager",
          entryPath: ".skills/project-memory-manager/SKILL.md"
        }
      });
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
      projectId: "project_skill_route",
      agentSessionId: "as_skill_route",
      provider: "fake",
      runnerMode: "fake",
      workspacePath,
      stateRoot,
      defaults: {
        model: "default",
        permissionMode: "acceptEdits",
        thinkingEnabled: true
      }
    }
  });
  expect(response.statusCode).toBe(200);
  return response.json().agentDialogSessionId;
}

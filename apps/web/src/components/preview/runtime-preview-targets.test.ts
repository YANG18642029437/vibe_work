import { describe, expect, it } from "vitest"
import type { RunProfileIndex, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"
import { buildRuntimePreviewTargets } from "./runtime-preview-targets"

const checkedAt = "2026-05-16T00:00:00.000Z"

describe("buildRuntimePreviewTargets", () => {
  it("uses the primary running profile as the default preview target", () => {
    const preview: ProjectPreviewView = {
      projectId: "project-1",
      status: "ready",
      port: 4173,
      url: "http://localhost:4173/",
      source: "control-plane",
      checkedAt,
    }
    const index: RunProfileIndex = {
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: checkedAt,
      profiles: [
        profile("api", "API 服务", 8080),
        profile("web", "Web 前端", 3000, true),
      ],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: checkedAt,
      profiles: {
        api: running("api", "http://127.0.0.1:8080/"),
        web: running("web", "http://127.0.0.1:3000/"),
      },
    }

    const result = buildRuntimePreviewTargets({ preview, index, runtimeState })

    expect(result.defaultTargetId).toBe("run-profile:web")
    expect(result.targets.map((target) => target.id)).toEqual([
      "run-profile:web",
      "control-plane-preview",
      "run-profile:api",
    ])
    expect(result.targets[0]).toEqual(
      expect.objectContaining({
        label: "Web 前端",
        url: "http://127.0.0.1:3000/",
        primary: true,
      }),
    )
  })

  it("falls back to the control-plane preview when no profile marks a primary preview", () => {
    const preview: ProjectPreviewView = {
      projectId: "project-1",
      status: "ready",
      port: 4173,
      url: "http://localhost:4173/",
      checkedAt,
    }
    const index: RunProfileIndex = {
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: checkedAt,
      profiles: [profile("docs", "文档站点", 5174)],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: checkedAt,
      profiles: {
        docs: running("docs", "http://127.0.0.1:5174/"),
      },
    }

    const result = buildRuntimePreviewTargets({ preview, index, runtimeState })

    expect(result.defaultTargetId).toBe("control-plane-preview")
    expect(result.targets.map((target) => target.label)).toEqual(["默认预览", "文档站点"])
  })
})

function profile(profileId: string, name: string, port: number, primaryPreview = false): RunProfileIndex["profiles"][number] {
  return {
    profileId,
    name,
    type: "frontend",
    cwd: ".",
    primaryPreview,
    startCommand: `pnpm dev --port ${port}`,
    ports: [{ containerPort: port, protocol: "http", preview: true, path: "/" }],
    healthCheck: { type: "http", url: `http://127.0.0.1:${port}/`, expectedStatus: 200 },
    runMode: "manual",
  }
}

function running(profileId: string, url: string): RunProfileRuntimeState["profiles"][string] {
  return {
    profileId,
    status: "running",
    updatedAt: checkedAt,
    url,
    logs: ["ready"],
  }
}

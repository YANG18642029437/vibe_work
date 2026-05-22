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

  it("uses the first running run profile instead of stale control-plane preview when profiles are configured", () => {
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

    expect(result.defaultTargetId).toBe("run-profile:docs")
    expect(result.targets.map((target) => target.label)).toEqual(["文档站点"])
  })

  it("returns no preview target when run profiles are configured but none are running", () => {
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
      profiles: [profile("api", "API 服务", 23001)],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: checkedAt,
      profiles: {
        api: { ...running("api", "http://127.0.0.1:23001/"), status: "failed" },
      },
    }

    const result = buildRuntimePreviewTargets({ preview, index, runtimeState })

    expect(result.defaultTargetId).toBeUndefined()
    expect(result.targets).toEqual([])
  })

  it("rewrites sandbox-local profile urls to the OpenSandbox proxy port", () => {
    const index: RunProfileIndex = {
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: checkedAt,
      profiles: [profile("snake", "Snake React 前端", 5175)],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: checkedAt,
      profiles: {
        snake: running("snake", "http://127.0.0.1:5175/"),
      },
    }

    const result = buildRuntimePreviewTargets({
      index,
      runtimeState,
      agentDialogBaseUrl: "/opensandbox/sandboxes/sandbox-1/proxy/8787",
    })

    expect(result.targets[0]).toEqual(
      expect.objectContaining({
        label: "Snake React 前端",
        url: "/opensandbox/sandboxes/sandbox-1/proxy/5175/",
      }),
    )
  })

  it("uses a local preview host so absolute dev-server assets stay inside the sandbox proxy", () => {
    const index: RunProfileIndex = {
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: checkedAt,
      profiles: [profile("tetris", "Tetris React 前端", 5174)],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: checkedAt,
      profiles: {
        tetris: running("tetris", "http://127.0.0.1:5174/"),
      },
    }

    const result = buildRuntimePreviewTargets({
      index,
      runtimeState,
      agentDialogBaseUrl: "/opensandbox/sandboxes/sandbox-1/proxy/8787",
      previewHost: "127.0.0.1:31080",
      previewProtocol: "http:",
    })

    expect(result.targets[0]?.url).toBe("http://vw-sandbox-1-p5174.localhost:31080/")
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

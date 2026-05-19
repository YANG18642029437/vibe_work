import { describe, expect, it } from "vitest"
import {
  matchProfilesForChangedPaths,
  profilesToStartOnWorkspaceOpen,
} from "./run-profile-policies"
import type { RunProfile, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

const baseProfile: RunProfile = {
  profileId: "web",
  name: "Web",
  type: "frontend",
  cwd: "app/web",
  startCommand: "npm run dev",
  ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
  healthCheck: { type: "http", url: "http://127.0.0.1:3000/" },
  runMode: "long_running",
}

describe("run profile policies", () => {
  it("selects long-running auto restart profiles that are not already active", () => {
    const profiles: RunProfile[] = [
      { ...baseProfile, profileId: "running", autoRestart: true },
      { ...baseProfile, profileId: "starting", autoRestart: true },
      { ...baseProfile, profileId: "stopped", autoRestart: true },
      { ...baseProfile, profileId: "manual", runMode: "manual", autoRestart: true },
      { ...baseProfile, profileId: "disabled", autoRestart: false },
    ]
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: "2026-05-19T00:00:00.000Z",
      profiles: {
        running: { profileId: "running", status: "running", updatedAt: "2026-05-19T00:00:00.000Z", logs: [] },
        starting: { profileId: "starting", status: "starting", updatedAt: "2026-05-19T00:00:00.000Z", logs: [] },
        stopped: { profileId: "stopped", status: "stopped", updatedAt: "2026-05-19T00:00:00.000Z", logs: [] },
      },
    }

    expect(profilesToStartOnWorkspaceOpen(profiles, runtimeState).map((profile) => profile.profileId)).toEqual([
      "stopped",
    ])
  })

  it("matches AI changed paths against enabled watch scopes or profile cwd", () => {
    const profiles: RunProfile[] = [
      { ...baseProfile, profileId: "snake", cwd: "app/snake", watchChanges: true, watchScopes: ["app/snake"] },
      { ...baseProfile, profileId: "gomoku", cwd: "app/gomoku", watchChanges: true },
      { ...baseProfile, profileId: "docs", cwd: "docs", watchChanges: false, watchScopes: ["docs"] },
    ]

    expect(matchProfilesForChangedPaths(profiles, ["app/gomoku/src/main.ts", "README.md"]).map((profile) => profile.profileId)).toEqual([
      "gomoku",
    ])
    expect(matchProfilesForChangedPaths(profiles, ["app/snake"]).map((profile) => profile.profileId)).toEqual([
      "snake",
    ])
    expect(matchProfilesForChangedPaths(profiles, ["docs/readme.md"]).map((profile) => profile.profileId)).toEqual([])
  })
})

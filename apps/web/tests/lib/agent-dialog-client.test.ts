import { describe, expect, it } from "vitest"

import { buildWorkspaceTerminalWebSocketUrl } from "@/lib/api/agent-dialog-client"

describe("agent-dialog client URL helpers", () => {
  it("resolves same-origin sandbox proxy base URLs before building websocket URLs", () => {
    window.history.pushState({}, "", "/projects/project_1")

    const url = buildWorkspaceTerminalWebSocketUrl({
      agentDialogBaseUrl: "/sandboxes/sandbox_1/proxy/8787",
      webSocketUrl: "/v1/sessions/adlg_1/terminals/term_1/ws",
      accessToken: "runtime-token",
    })

    const websocketOrigin = window.location.origin.replace(/^http/, "ws")
    expect(url).toBe(`${websocketOrigin}/sandboxes/sandbox_1/proxy/8787/v1/sessions/adlg_1/terminals/term_1/ws?accessToken=runtime-token`)
  })

  it("routes cluster-internal OpenSandbox URLs through the web proxy", () => {
    window.history.pushState({}, "", "/projects/project_1")

    const url = buildWorkspaceTerminalWebSocketUrl({
      agentDialogBaseUrl: "http://opensandbox-server.vibe-work.svc.cluster.local/sandboxes/sandbox_1/proxy/8787",
      webSocketUrl: "/v1/sessions/adlg_1/terminals/term_1/ws",
      accessToken: "runtime-token",
    })

    const websocketOrigin = window.location.origin.replace(/^http/, "ws")
    expect(url).toBe(`${websocketOrigin}/opensandbox/sandboxes/sandbox_1/proxy/8787/v1/sessions/adlg_1/terminals/term_1/ws?accessToken=runtime-token`)
  })
})

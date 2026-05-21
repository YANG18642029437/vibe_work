import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useLocalIntranet } from "./use-local-intranet"

describe("useLocalIntranet", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("loads local intranet state and creates a lease through agent-dialog", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(jsonResponse(localIntranetState({ webSocketPath: "/v1/sessions/adlg_1/local-intranet/connect?leaseToken=token_1" })))
      }
      return Promise.resolve(jsonResponse(localIntranetState()))
    })
    vi.stubGlobal("fetch", fetchMock)

    const { result } = renderHook(
      () =>
        useLocalIntranet({
          agentDialogBaseUrl: "http://agent-dialog.test",
          agentDialogSessionId: "adlg_1",
        }),
      { wrapper: QueryWrapper },
    )

    await waitFor(() => {
      expect(result.current.state?.status).toBe("disabled")
    })

    await result.current.createLease()

    expect(fetchMock).toHaveBeenCalledWith(
      "http://agent-dialog.test/v1/sessions/adlg_1/local-intranet/leases",
      expect.objectContaining({ method: "POST" }),
    )
  })

  it("saves allowlist through agent-dialog", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return Promise.resolve(jsonResponse(localIntranetState({
          allowlist: [{
            id: "orders",
            protocol: "https",
            host: "intranet.company.local",
            port: 443,
            pathPrefix: "/api/orders",
            methods: ["GET"],
          }],
        })))
      }
      return Promise.resolve(jsonResponse(localIntranetState()))
    })
    vi.stubGlobal("fetch", fetchMock)

    const { result } = renderHook(
      () =>
        useLocalIntranet({
          agentDialogBaseUrl: "http://agent-dialog.test",
          agentDialogSessionId: "adlg_1",
        }),
      { wrapper: QueryWrapper },
    )

    await waitFor(() => {
      expect(result.current.state?.status).toBe("disabled")
    })

    await result.current.saveAllowlist([
      {
        id: "orders",
        protocol: "https",
        host: "intranet.company.local",
        port: 443,
        pathPrefix: "/api/orders",
        methods: ["GET"],
      },
    ])

    expect(fetchMock).toHaveBeenCalledWith(
      "http://agent-dialog.test/v1/sessions/adlg_1/local-intranet/allowlist",
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({ "content-type": "application/json" }),
        body: JSON.stringify({
          allowlist: [{
            id: "orders",
            protocol: "https",
            host: "intranet.company.local",
            port: 443,
            pathPrefix: "/api/orders",
            methods: ["GET"],
          }],
        }),
      }),
    )
  })
})

function QueryWrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

function localIntranetState(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: "adlg_1",
    status: "disabled",
    webSocketPath: null,
    connectorName: null,
    leaseExpiresAt: null,
    allowlist: [],
    requests: [],
    ...overrides,
  }
}

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  } as Response
}

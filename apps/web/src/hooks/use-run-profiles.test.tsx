import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useRunProfiles } from "./use-run-profiles"

describe("useRunProfiles", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("loads and saves run profiles through agent-dialog", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return Promise.resolve(jsonResponse({ sessionId: "adlg_1", index: JSON.parse(String(init.body)).index }))
      }
      return Promise.resolve(
        jsonResponse({
          sessionId: "adlg_1",
          index: { schemaVersion: 1, generatedBy: "vibe-work-workspace-preview", updatedAt: "2026-05-15T00:00:00.000Z", profiles: [] },
          runtimeState: { schemaVersion: 1, updatedAt: "2026-05-15T00:00:00.000Z", profiles: {} },
        }),
      )
    })
    vi.stubGlobal("fetch", fetchMock)

    const { result } = renderHook(
      () =>
        useRunProfiles({
          agentDialogBaseUrl: "http://agent-dialog.test",
          agentDialogSessionId: "adlg_1",
        }),
      { wrapper: QueryWrapper },
    )

    await waitFor(() => {
      expect(result.current.index?.profiles).toEqual([])
    })

    await result.current.saveProfiles({
      schemaVersion: 1,
      generatedBy: "vibe-work-workspace-preview",
      updatedAt: "2026-05-15T00:00:00.000Z",
      profiles: [],
    })

    expect(fetchMock).toHaveBeenCalledWith("http://agent-dialog.test/v1/sessions/adlg_1/run-profiles", expect.objectContaining({ method: "PUT" }))
  })
})

function QueryWrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

function jsonResponse(body: unknown) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve(body),
  } as Response
}

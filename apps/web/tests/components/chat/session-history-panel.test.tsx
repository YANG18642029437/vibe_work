import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { updateSessionMetadata, type SessionMetadata } from "@/lib/api/agent-dialog-client"
import { SessionHistoryPanel } from "@/components/chat/session-history-panel"

describe("SessionHistoryPanel", () => {
  beforeAll(() => {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  })

  it("renders session title, provider, runner mode and last seen time", () => {
    render(
      <SessionHistoryPanel
        sessions={[
          metadata({
            title: "README 初始化",
            provider: "codex",
            runnerMode: "codex_app_server",
            lastSeenAt: "2026-05-11T10:24:00.000Z",
          }),
        ]}
        currentSessionId="adlg_1"
        onArchive={vi.fn()}
        onRename={vi.fn()}
        onToggleStar={vi.fn()}
      />,
    )

    const item = screen.getByRole("listitem", { name: /README 初始化/ })
    expect(within(item).getByText("README 初始化")).toBeInTheDocument()
    expect(within(item).getByText("codex")).toBeInTheDocument()
    expect(within(item).getByText("codex_app_server")).toBeInTheDocument()
    expect(within(item).getByText("2026-05-11 10:24")).toBeInTheDocument()
  })

  it("shows starred sessions before normal sessions", () => {
    render(
      <SessionHistoryPanel
        sessions={[
          metadata({ agentDialogSessionId: "adlg_normal", title: "普通会话", starred: false }),
          metadata({ agentDialogSessionId: "adlg_starred", title: "收藏会话", starred: true }),
        ]}
        onArchive={vi.fn()}
        onRename={vi.fn()}
        onToggleStar={vi.fn()}
      />,
    )

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      expect.stringContaining("收藏会话"),
      expect.stringContaining("普通会话"),
    ])
  })

  it("archives a session and relies on refreshed data to hide it", async () => {
    const user = userEvent.setup()
    const onArchive = vi.fn()
    const view = render(
      <SessionHistoryPanel
        sessions={[metadata({ agentDialogSessionId: "adlg_1", title: "可归档会话" })]}
        onArchive={onArchive}
        onRename={vi.fn()}
        onToggleStar={vi.fn()}
      />,
    )

    await user.click(screen.getByRole("button", { name: "归档 可归档会话" }))

    expect(onArchive).toHaveBeenCalledWith("adlg_1")

    view.rerender(
      <SessionHistoryPanel sessions={[]} onArchive={onArchive} onRename={vi.fn()} onToggleStar={vi.fn()} />,
    )
    expect(screen.queryByText("可归档会话")).not.toBeInTheDocument()
  })

  it("renames a session through the metadata patch callback", async () => {
    const user = userEvent.setup()
    const onRename = vi.fn()
    render(
      <SessionHistoryPanel
        sessions={[metadata({ agentDialogSessionId: "adlg_1", title: "旧标题" })]}
        onArchive={vi.fn()}
        onRename={onRename}
        onToggleStar={vi.fn()}
      />,
    )

    await user.click(screen.getByRole("button", { name: "重命名 旧标题" }))
    await user.clear(screen.getByLabelText("会话标题"))
    await user.type(screen.getByLabelText("会话标题"), "新标题")
    await user.click(screen.getByRole("button", { name: "保存标题" }))

    expect(onRename).toHaveBeenCalledWith("adlg_1", "新标题")
  })
})

describe("session metadata API client", () => {
  it("sends PATCH /metadata for title updates", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(metadata({ title: "新标题" })), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    )

    await updateSessionMetadata({
      agentDialogBaseUrl: "http://agent-dialog.test/",
      agentDialogSessionId: "adlg_1",
      accessToken: "runtime-token",
      patch: { title: "新标题" },
    })

    expect(fetchMock).toHaveBeenCalledWith("http://agent-dialog.test/v1/sessions/adlg_1/metadata", {
      method: "PATCH",
      headers: {
        authorization: "Bearer runtime-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ title: "新标题" }),
    })

    fetchMock.mockRestore()
  })
})

function metadata(overrides: Partial<SessionMetadata> = {}): SessionMetadata {
  return {
    agentSessionId: "agent_1",
    agentDialogSessionId: "adlg_1",
    externalSessionId: null,
    provider: "codex",
    runnerMode: "codex_app_server",
    title: "默认会话",
    titleSource: "fallback",
    starred: false,
    archived: false,
    createdAt: "2026-05-11T09:00:00.000Z",
    updatedAt: "2026-05-11T10:24:00.000Z",
    lastSeenAt: "2026-05-11T10:24:00.000Z",
    summary: {
      messageCount: 0,
    },
    ...overrides,
  }
}

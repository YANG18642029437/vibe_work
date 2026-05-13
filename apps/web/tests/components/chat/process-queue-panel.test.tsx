import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ProcessQueuePanel } from "@/components/chat/process-queue-panel"

describe("ProcessQueuePanel", () => {
  it("shows active and queued runs", () => {
    render(
      <ProcessQueuePanel
        queue={{
          processState: "running",
          activeRun: {
            runId: "run_a",
            messageId: "msg_a",
            status: "running",
            startedAt: "2026-05-11T12:00:00.000Z",
          },
          queuedCount: 1,
          queuedMessages: [
            {
              runId: "run_b",
              messageId: "msg_b",
              textPreview: "继续创建 test 文件夹",
              status: "queued",
              queuedAt: "2026-05-11T12:01:00.000Z",
              position: 0,
            },
          ],
          lastRun: null,
          updatedAt: "2026-05-11T12:01:00.000Z",
        }}
        onCancelQueuedRun={vi.fn()}
        updatingRunId={null}
      />,
    )

    expect(screen.getByText("运行中")).toBeInTheDocument()
    expect(screen.getByText("排队 1")).toBeInTheDocument()
    expect(screen.getByText("#1 继续创建 test 文件夹")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "取消排队 run_b" })).toBeInTheDocument()
  })

  it("calls cancel for queued run", async () => {
    const onCancelQueuedRun = vi.fn()
    render(
      <ProcessQueuePanel
        queue={{
          processState: "running",
          activeRun: null,
          queuedCount: 1,
          queuedMessages: [
            {
              runId: "run_b",
              messageId: "msg_b",
              textPreview: "继续创建 test 文件夹",
              status: "queued",
              queuedAt: "2026-05-11T12:01:00.000Z",
              position: 0,
            },
          ],
          lastRun: null,
          updatedAt: "2026-05-11T12:01:00.000Z",
        }}
        onCancelQueuedRun={onCancelQueuedRun}
        updatingRunId={null}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "取消排队 run_b" }))
    expect(onCancelQueuedRun).toHaveBeenCalledWith("run_b")
  })
})

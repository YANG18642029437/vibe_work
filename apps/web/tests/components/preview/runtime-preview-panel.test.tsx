import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RuntimePreviewPanel } from "@/components/preview/runtime-preview-panel"
import { AGENT_DIALOG_SETTINGS_TAB } from "@/components/preview/runtime-preview-tabs"

describe("RuntimePreviewPanel", () => {
  it("renders ready preview iframe", () => {
    const onRefresh = vi.fn()
    render(
      <RuntimePreviewPanel
        preview={{
          projectId: "project_1",
          status: "ready",
          port: 3000,
          url: "http://127.0.0.1:3000",
          source: "configured",
          checkedAt: "2026-05-08T00:00:00Z",
          message: null,
        }}
        loading={false}
        onRefresh={onRefresh}
      />,
    )

    expect(screen.getByTitle("runtime-preview")).toBeInTheDocument()
    expect(screen.getByText("http://127.0.0.1:3000")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "刷新预览" }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it("renders not configured state", () => {
    render(<RuntimePreviewPanel loading={false} onRefresh={() => {}} />)
    expect(screen.getByText("预览能力暂未配置")).toBeInTheDocument()
    expect(screen.getByText(/VIBE_WORK_PREVIEW_PORT/)).toBeInTheDocument()
  })

  it("does not render a duplicate file header above workspace previews", () => {
    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={() => {}}
        activeTab="file:test-excel.xlsx"
        openedFiles={[
          {
            path: "test-excel.xlsx",
            status: "ready",
            preview: {
              path: "test-excel.xlsx",
              name: "test-excel.xlsx",
              extension: ".xlsx",
              mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              sizeBytes: 200,
              modifiedAt: "2026-05-12T00:00:00Z",
              kind: "spreadsheet",
              truncated: false,
              preview: {
                type: "spreadsheet",
                activeSheet: "测试表",
                maxRows: 100,
                maxColumns: 50,
                sheets: [
                  {
                    name: "测试表",
                    rows: [
                      ["项目", "数量"],
                      ["苹果", "3"],
                    ],
                    truncated: false,
                  },
                ],
              },
            },
          },
        ]}
      />,
    )

    expect(screen.getAllByText("test-excel.xlsx")).toHaveLength(1)
    expect(screen.getByText("项目")).toBeInTheDocument()
    expect(screen.getByText("苹果")).toBeInTheDocument()
  })

  it("renders agent-dialog settings as a closable preview tab", () => {
    const onCloseAgentDialogSettings = vi.fn()

    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={() => {}}
        activeTab={AGENT_DIALOG_SETTINGS_TAB}
        agentDialogSettingsOpen
        onCloseAgentDialogSettings={onCloseAgentDialogSettings}
        agentDialogSettings={<div>设置页内容</div>}
      />,
    )

    expect(screen.getByRole("button", { name: "Agent Dialog 设置" })).toBeInTheDocument()
    expect(screen.getByText("设置页内容")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "关闭 Agent Dialog 设置" }))
    expect(onCloseAgentDialogSettings).toHaveBeenCalledTimes(1)
  })
})

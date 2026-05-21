import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { LocalIntranetPanel } from "./local-intranet-panel"

describe("LocalIntranetPanel", () => {
  it("renders disabled empty state and action buttons", () => {
    const onCreateLease = vi.fn()
    const onAskAiConfigure = vi.fn()

    render(<LocalIntranetPanel onCreateLease={onCreateLease} onAskAiConfigure={onAskAiConfigure} />)

    expect(screen.getByText("内网穿透配置")).toBeInTheDocument()
    expect(screen.getByText("状态：未启用")).toBeInTheDocument()
    expect(screen.getByText("尚未配置允许访问的内网 API。")).toBeInTheDocument()
    expect(screen.getByText("还没有通过本机内网能力发起请求。")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "生成 Pairing Code" }))
    expect(onCreateLease).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "让 AI 帮我配置" }))
    expect(onAskAiConfigure).toHaveBeenCalledTimes(1)
  })
})

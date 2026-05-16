import { fireEvent, render, screen } from "@testing-library/react"
import { beforeAll, describe, expect, it, vi } from "vitest"
import { ModeSelector } from "@/components/chat/mode-selector"

describe("ModeSelector", () => {
  beforeAll(() => {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: vi.fn(),
      writable: true,
    })
  })

  it("renders yepanywhere-style permission mode options and calls onModeChange", () => {
    const onModeChange = vi.fn()

    render(
      <ModeSelector
        value="default"
        disabled={false}
        onModeChange={onModeChange}
      />,
    )

    fireEvent.click(screen.getByRole("combobox", { name: "权限模式快捷切换" }))
    expect(screen.getByRole("option", { name: "修改前先询问" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "自动编辑" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "计划模式" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "绕过权限" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("option", { name: "计划模式" }))
    expect(onModeChange).toHaveBeenCalledWith("plan")
  })
})

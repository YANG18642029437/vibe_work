import { describe, expect, it } from "vitest"
import { formatTerminalCwd } from "@/components/terminal/terminal-format"

describe("TerminalStatusBar", () => {
  it("formats sandbox workspace paths as a short project path", () => {
    expect(formatTerminalCwd("/workspace/projects/ws_e5a4c661c87b")).toBe("~/project")
    expect(formatTerminalCwd("/workspace/projects/ws_e5a4c661c87b/src/app")).toBe("~/project/src/app")
  })

  it("keeps non-workspace paths readable", () => {
    expect(formatTerminalCwd("/tmp/example/project")).toBe(".../example/project")
    expect(formatTerminalCwd(undefined)).toBe("等待 sandbox session")
  })
})

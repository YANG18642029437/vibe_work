import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { MarkdownDocumentPreview } from "./markdown-document-preview"

describe("MarkdownDocumentPreview", () => {
  it("renders markdown structure outside fenced code blocks", () => {
    render(
      <MarkdownDocumentPreview
        content={`# 标题

普通段落包含 **加粗** 和 *斜体*。

- 项目一
- 项目二
`}
      />,
    )

    expect(screen.getByRole("heading", { level: 1, name: "标题" })).toBeInTheDocument()
    expect(screen.getByText("加粗")).toHaveClass("workspace-markdown-strong")
    expect(screen.getByText("斜体")).toHaveClass("workspace-markdown-em")
    expect(screen.getByRole("list")).toBeInTheDocument()
  })

  it("keeps fenced markdown examples as code instead of rendering them", () => {
    render(
      <MarkdownDocumentPreview
        content={`## 示例

\`\`\`md
# 一级标题
**加粗**
\`\`\`
`}
      />,
    )

    expect(screen.getByRole("heading", { level: 2, name: "示例" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { level: 1, name: "一级标题" })).not.toBeInTheDocument()
    const codeBlock = screen.getByText(/# 一级标题/).closest("pre")
    expect(codeBlock).toHaveClass("workspace-markdown-pre")
    expect(codeBlock?.textContent).toContain("**加粗**")
  })
})

import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ProjectCardGrid } from "./project-card-grid"
import type { ProjectCardView } from "@/lib/api/control-plane-client"

describe("ProjectCardGrid", () => {
  it("confirms before deleting a project", async () => {
    const onDeleteProject = vi.fn()
    const project = projectView()

    render(
      <MemoryRouter>
        <ProjectCardGrid projects={[project]} onDeleteProject={onDeleteProject} />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole("button", { name: "删除项目 删除测试项目" }))
    expect(screen.getByRole("dialog", { name: "删除项目" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "删除" }))

    expect(onDeleteProject).toHaveBeenCalledWith(project)
  })
})

function projectView(): ProjectCardView {
  return {
    projectId: "project_delete_test",
    name: "删除测试项目",
    description: "demo",
    provider: "codex",
    runnerMode: "codex_app_server",
    projectStatus: "active",
    sandboxStatus: "ready",
    lastError: null,
    lastEditedAt: "2026-05-23T08:00:00Z",
  }
}

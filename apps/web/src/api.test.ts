import { afterEach, describe, expect, it, vi } from "vitest";
import { createProjectWithInitialTask } from "./api";

describe("control-plane api client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a project and initial task through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            project: {
              projectId: "project_web",
              name: "CRM 工作台",
              type: "web_app",
              prompt: "做一个 CRM 工作台",
              createdAt: "2026-04-28T09:00:00.000Z",
              updatedAt: "2026-04-28T09:00:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url === "/api/projects/project_web/tasks" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: {
              taskId: "task_initial",
              projectId: "project_web",
              title: "生成初始版本",
              status: "pending",
              prompt: "做一个 CRM 工作台",
              planPath: null,
              summaryPath: null,
              sandboxId: null,
              verificationStatus: "not_run",
              commitHash: null,
              createdAt: "2026-04-28T09:00:01.000Z",
              updatedAt: "2026-04-28T09:00:01.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await createProjectWithInitialTask({
      name: "CRM 工作台",
      type: "web_app",
      prompt: "做一个 CRM 工作台"
    });

    expect(result.project.projectId).toBe("project_web");
    expect(result.task.taskId).toBe("task_initial");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      name: "CRM 工作台",
      type: "web_app",
      prompt: "做一个 CRM 工作台"
    });
  });
});

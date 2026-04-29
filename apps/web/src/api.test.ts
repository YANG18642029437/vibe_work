import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createProjectTask,
  createProjectWithInitialTask,
  deployTask,
  listTaskFiles,
  readLatestTaskDeployment,
  readTaskDeploymentDetail,
  readTaskDeploymentHistory,
  readTaskFile,
  readTaskConversations,
  readTaskPreview,
  runTaskWithAiPlan,
  runTaskWithAi,
  writeTaskFile
} from "@/lib/workbench/api";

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

  it("creates a follow-up task through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects/project_web/tasks" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: {
              taskId: "task_followup",
              projectId: "project_web",
              title: "补全报表",
              status: "pending",
              prompt: "增加周报导出页面",
              planPath: null,
              summaryPath: null,
              sandboxId: null,
              verificationStatus: "not_run",
              commitHash: null,
              createdAt: "2026-04-28T13:00:00.000Z",
              updatedAt: "2026-04-28T13:00:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await createProjectTask("project_web", {
      title: "补全报表",
      prompt: "增加周报导出页面"
    });

    expect(result.taskId).toBe("task_followup");
    expect(result.projectId).toBe("project_web");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      title: "补全报表",
      prompt: "增加周报导出页面"
    });
  });

  it("reads task workspace files through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/tasks/task_initial/files/list?path=.") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            sandbox: { sandboxId: "sandbox_1" },
            files: {
              path: "/workspace",
              items: [
                {
                  name: "README.md",
                  isDir: false,
                  size: 17,
                  modTime: "2026-04-28T10:00:00Z"
                }
              ]
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url === "/api/tasks/task_initial/files/read?path=README.md") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            sandbox: { sandboxId: "sandbox_1" },
            file: {
              path: "/workspace/README.md",
              content: "hello-from-readme"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const files = await listTaskFiles("task_initial");
    const file = await readTaskFile("task_initial", "README.md");

    expect(files.files.items).toHaveLength(1);
    expect(files.files.items[0].name).toBe("README.md");
    expect(file.file.content).toBe("hello-from-readme");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("writes task workspace file through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/tasks/task_initial/files/write" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            sandbox: { sandboxId: "sandbox_1" },
            file: {
              path: "/workspace/src/main.ts",
              written: true
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await writeTaskFile("task_initial", "src/main.ts", "console.log('hello');");

    expect(result.file.written).toBe(true);
    expect(result.file.path).toContain("src/main.ts");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      path: "src/main.ts",
      content: "console.log('hello');"
    });
  });

  it("reads task html preview through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/tasks/task_initial/preview?path=index.html") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            sandbox: { sandboxId: "sandbox_1" },
            preview: {
              status: "ready",
              entryPath: "index.html",
              contentType: "text/html",
              html: "<h1>Preview</h1>"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const result = await readTaskPreview("task_initial");

    expect(result.preview.status).toBe("ready");
    expect(result.preview.html).toBe("<h1>Preview</h1>");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("creates and reads task deployment through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/tasks/task_initial/deploy" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            deployment: {
              deploymentId: "deploy_1",
              taskId: "task_initial",
              sandboxId: "sandbox_1",
              target: "k8s-sandbox",
              status: "ready",
              message: "deployment placeholder completed",
              logs: ["publish placeholder release"],
              previewPath: "index.html",
              taskSnapshot: {
                taskStatus: "succeeded",
                verificationStatus: "passed",
                planPath: "docs/superpowers/plans/demo-plan.md",
                summaryPath: "docs/summaries/demo-summary.md",
                commitHash: "commit_from_deploy_api"
              },
              createdAt: "2026-04-28T11:30:00.000Z",
              updatedAt: "2026-04-28T11:30:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      if (url === "/api/tasks/task_initial/deployments/latest") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            deployment: {
              deploymentId: "deploy_1",
              taskId: "task_initial",
              sandboxId: "sandbox_1",
              target: "k8s-sandbox",
              status: "ready",
              message: "deployment placeholder completed",
              logs: ["publish placeholder release"],
              previewPath: "index.html",
              taskSnapshot: {
                taskStatus: "succeeded",
                verificationStatus: "passed",
                planPath: "docs/superpowers/plans/demo-plan.md",
                summaryPath: "docs/summaries/demo-summary.md",
                commitHash: "commit_from_deploy_api"
              },
              createdAt: "2026-04-28T11:30:00.000Z",
              updatedAt: "2026-04-28T11:30:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/deployments/deploy_2") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            deployment: {
              deploymentId: "deploy_2",
              taskId: "task_initial",
              sandboxId: "sandbox_1",
              target: "k8s-sandbox",
              status: "ready",
              message: "deployment detail payload",
              logs: ["detail-log-2"],
              previewPath: "index.html",
              taskSnapshot: {
                taskStatus: "succeeded",
                verificationStatus: "passed",
                planPath: "docs/superpowers/plans/demo-plan-2.md",
                summaryPath: "docs/summaries/demo-summary-2.md",
                commitHash: "commit_from_deploy_api_2"
              },
              createdAt: "2026-04-28T11:40:00.000Z",
              updatedAt: "2026-04-28T11:40:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/deployments?limit=20") {
        return new Response(
          JSON.stringify({
            task: { taskId: "task_initial", sandboxId: "sandbox_1" },
            deployments: [
              {
                deploymentId: "deploy_2",
                taskId: "task_initial",
                sandboxId: "sandbox_1",
                target: "k8s-sandbox",
                status: "ready",
                message: "deployment placeholder completed",
                logs: ["publish placeholder release"],
                previewPath: "index.html",
                taskSnapshot: {
                  taskStatus: "succeeded",
                  verificationStatus: "passed",
                  planPath: "docs/superpowers/plans/demo-plan.md",
                  summaryPath: "docs/summaries/demo-summary.md",
                  commitHash: "commit_from_deploy_api_2"
                },
                createdAt: "2026-04-28T11:40:00.000Z",
                updatedAt: "2026-04-28T11:40:00.000Z"
              },
              {
                deploymentId: "deploy_1",
                taskId: "task_initial",
                sandboxId: "sandbox_1",
                target: "k8s-sandbox",
                status: "ready",
                message: "deployment placeholder completed",
                logs: ["snapshot workspace metadata"],
                previewPath: "index.html",
                taskSnapshot: {
                  taskStatus: "running",
                  verificationStatus: "not_run",
                  planPath: "docs/superpowers/plans/demo-plan-1.md",
                  summaryPath: null,
                  commitHash: "commit_from_deploy_api_1"
                },
                createdAt: "2026-04-28T11:30:00.000Z",
                updatedAt: "2026-04-28T11:30:00.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    const created = await deployTask("task_initial");
    const latest = await readLatestTaskDeployment("task_initial");
    const history = await readTaskDeploymentHistory("task_initial");
    const detail = await readTaskDeploymentDetail("task_initial", "deploy_2");

    expect(created.deployment.deploymentId).toBe("deploy_1");
    expect(created.deployment.taskSnapshot.commitHash).toBe("commit_from_deploy_api");
    expect(latest.deployment.status).toBe("ready");
    expect(history.deployments).toHaveLength(2);
    expect(history.deployments[0].deploymentId).toBe("deploy_2");
    expect(history.deployments[0].taskSnapshot.commitHash).toBe("commit_from_deploy_api_2");
    expect(detail.deployment.message).toBe("deployment detail payload");
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("runs task by natural language planning through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/tasks/task_initial/ai-run" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: {
              taskId: "task_initial",
              projectId: "project_web",
              title: "生成初始版本",
              status: "succeeded",
              prompt: "生成一个预览页面",
              planPath: null,
              summaryPath: null,
              sandboxId: "sandbox_1",
              verificationStatus: "passed",
              commitHash: null,
              createdAt: "2026-04-28T12:00:00.000Z",
              updatedAt: "2026-04-28T12:00:00.000Z"
            },
            sandbox: {
              sandboxId: "sandbox_1",
              created: true
            },
            planning: {
              mode: "rule-based",
              prompt: "生成一个预览页面",
              strategy: "html_scaffold",
              steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
              command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html"
            },
            execution: {
              command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html",
              exitCode: 0,
              stdout: "",
              stderr: "",
              durationMs: 6,
              truncated: false
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runTaskWithAi("task_initial", "生成一个预览页面");

    expect(result.task.status).toBe("succeeded");
    expect(result.planning.strategy).toBe("html_scaffold");
    expect(result.planning.command).toContain("index.html");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      prompt: "生成一个预览页面"
    });
  });

  it("plans task by natural language through the API proxy without execution", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/tasks/task_initial/ai-plan" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            task: {
              taskId: "task_initial",
              projectId: "project_web",
              title: "生成初始版本",
              status: "pending",
              prompt: "生成一个预览页面",
              planPath: null,
              summaryPath: null,
              sandboxId: null,
              verificationStatus: "not_run",
              commitHash: null,
              createdAt: "2026-04-28T12:00:00.000Z",
              updatedAt: "2026-04-28T12:00:00.000Z"
            },
            planning: {
              mode: "rule-based",
              prompt: "生成一个预览页面",
              strategy: "html_scaffold",
              steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
              command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runTaskWithAiPlan("task_initial", "生成一个预览页面");

    expect(result.task.status).toBe("pending");
    expect(result.planning.strategy).toBe("html_scaffold");
    expect(result.planning.command).toContain("index.html");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      prompt: "生成一个预览页面"
    });
  });

  it("reads task conversation timeline through the API proxy", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task: {
              taskId: "task_initial",
              projectId: "project_web",
              title: "生成初始版本",
              status: "succeeded",
              prompt: "生成一个预览页面",
              planPath: null,
              summaryPath: null,
              sandboxId: "sandbox_1",
              verificationStatus: "passed",
              commitHash: null,
              createdAt: "2026-04-28T12:00:00.000Z",
              updatedAt: "2026-04-28T12:00:00.000Z"
            },
            messages: [
              {
                messageId: "msg_1",
                taskId: "task_initial",
                role: "user",
                kind: "prompt",
                content: "生成一个预览页面",
                createdAt: "2026-04-28T12:00:01.000Z"
              },
              {
                messageId: "msg_2",
                taskId: "task_initial",
                role: "assistant",
                kind: "plan",
                content: "strategy=html_scaffold | command=printf ...",
                createdAt: "2026-04-28T12:00:02.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await readTaskConversations("task_initial");
    expect(result.messages).toHaveLength(2);
    expect(result.messages[0].kind).toBe("prompt");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

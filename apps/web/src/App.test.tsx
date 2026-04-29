import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const project = {
  projectId: "project_web",
  name: "销售助手",
  type: "web_app",
  prompt: "创建一个销售线索跟进系统",
  createdAt: "2026-04-28T09:00:00.000Z",
  updatedAt: "2026-04-28T09:00:00.000Z"
};

const task = {
  taskId: "task_initial",
  projectId: "project_web",
  title: "生成初始版本",
  status: "pending",
  prompt: "创建一个销售线索跟进系统",
  planPath: null,
  summaryPath: null,
  sandboxId: null,
  verificationStatus: "not_run",
  commitHash: null,
  createdAt: "2026-04-28T09:00:01.000Z",
  updatedAt: "2026-04-28T09:00:01.000Z"
};

describe("web workbench", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a project with an initial task from the page", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === undefined) {
        return new Response(JSON.stringify({ projects: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects" && init?.method === "POST") {
        return new Response(JSON.stringify({ project }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === "POST") {
        return new Response(JSON.stringify({ task }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === undefined) {
        return new Response(JSON.stringify({ tasks: [task] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task,
            messages: []
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await userEvent.type(screen.getByLabelText("项目名称"), "销售助手");
    await userEvent.type(screen.getByLabelText("自然语言需求"), "创建一个销售线索跟进系统");
    await userEvent.click(screen.getByRole("button", { name: "创建项目" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "销售助手" })).toBeTruthy();
      expect(screen.getByText("生成初始版本")).toBeTruthy();
    });
  });

  it("creates a follow-up task and runs AI on the selected task", async () => {
    const followupTask = {
      ...task,
      taskId: "task_followup",
      title: "补全报表",
      prompt: "增加周报导出页面",
      createdAt: "2026-04-28T13:00:00.000Z",
      updatedAt: "2026-04-28T13:00:00.000Z"
    };

    const followupAiRun = {
      task: {
        ...followupTask,
        status: "succeeded" as const,
        sandboxId: "sandbox_2" as const,
        verificationStatus: "passed" as const
      },
      sandbox: {
        sandboxId: "sandbox_2",
        created: false
      },
      planning: {
        mode: "rule-based",
        prompt: "增加周报导出页面",
        strategy: "html_scaffold",
        steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
        command: "printf '<!doctype html><html><body><h1>Followup</h1></body></html>' > index.html"
      },
      execution: {
        command: "printf '<!doctype html><html><body><h1>Followup</h1></body></html>' > index.html",
        exitCode: 0,
        stdout: "",
        stderr: "",
        durationMs: 3,
        truncated: false
      }
    };

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === undefined) {
        return new Response(JSON.stringify({ projects: [project] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === undefined) {
        return new Response(JSON.stringify({ tasks: [task] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task,
            messages: []
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_followup/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task: followupAiRun.task,
            messages: [
              {
                messageId: "msg_1",
                taskId: "task_followup",
                role: "user",
                kind: "prompt",
                content: "增加周报导出页面",
                createdAt: "2026-04-28T13:00:10.000Z"
              },
              {
                messageId: "msg_2",
                taskId: "task_followup",
                role: "assistant",
                kind: "assistant_thought",
                content: "prompt=增加周报导出页面 | strategy=html_scaffold | mode=rule-based",
                createdAt: "2026-04-28T13:00:11.000Z"
              },
              {
                messageId: "msg_3",
                taskId: "task_followup",
                role: "assistant",
                kind: "planning_result",
                content: "strategy=html_scaffold | command=printf '<!doctype html><html><body><h1>Followup</h1></body></html>' > index.html",
                createdAt: "2026-04-28T13:00:12.000Z"
              },
              {
                messageId: "msg_4",
                taskId: "task_followup",
                role: "assistant",
                kind: "command_suggestion",
                content: "printf '<!doctype html><html><body><h1>Followup</h1></body></html>' > index.html",
                createdAt: "2026-04-28T13:00:13.000Z"
              },
              {
                messageId: "msg_5",
                taskId: "task_followup",
                role: "assistant",
                kind: "code_reference",
                content: "path=index.html | source=planning.command",
                createdAt: "2026-04-28T13:00:14.000Z"
              },
              {
                messageId: "msg_6",
                taskId: "task_followup",
                role: "assistant",
                kind: "command",
                content: "printf '<!doctype html><html><body><h1>Followup</h1></body></html>' > index.html",
                createdAt: "2026-04-28T13:00:15.000Z"
              },
              {
                messageId: "msg_7",
                taskId: "task_followup",
                role: "system",
                kind: "result",
                content: "exitCode=0 | stdout=<empty> | stderr=<empty>",
                createdAt: "2026-04-28T13:00:16.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === "POST") {
        return new Response(JSON.stringify({ task: followupTask }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/ai-chat" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            project,
            task: followupAiRun.task,
            tasks: [followupAiRun.task, task],
            mode: "run",
            planning: followupAiRun.planning,
            sandbox: followupAiRun.sandbox,
            execution: followupAiRun.execution
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_followup/logs?limit=50") {
        return new Response(
          JSON.stringify({
            task: followupAiRun.task,
            sandbox: { sandboxId: "sandbox_2" },
            logs: [{ message: "followup exec completed" }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_followup/files/list?path=.") {
        return new Response(
          JSON.stringify({
            task: followupAiRun.task,
            sandbox: { sandboxId: "sandbox_2" },
            files: {
              path: "/workspace",
              items: [{ name: "README.md", isDir: false, size: 25, modTime: "2026-04-28T13:01:00Z" }]
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_followup/files/read?path=README.md") {
        return new Response(
          JSON.stringify({
            task: followupAiRun.task,
            sandbox: { sandboxId: "sandbox_2" },
            file: {
              path: "/workspace/README.md",
              content: "# Follow-up task"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_followup/deployments?limit=20") {
        return new Response(
          JSON.stringify({
            task: followupAiRun.task,
            deployments: []
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("生成初始版本")).toBeTruthy();
    });

    expect(screen.getByRole("region", { name: "项目对话" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "工作区文件" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "运行面板" })).toBeTruthy();
    expect(screen.getByText("后台任务流水")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "添加上下文" })).toBeNull();
    expect(screen.queryByRole("button", { name: "上下文设置" })).toBeNull();
    expect(screen.queryByRole("button", { name: "语音输入" })).toBeNull();

    await userEvent.type(screen.getByLabelText("任务标题"), "补全报表");
    await userEvent.type(screen.getByLabelText("任务需求"), "增加周报导出页面");
    await userEvent.click(screen.getByRole("button", { name: "创建任务" }));

    await waitFor(() => {
      expect(screen.getByText("补全报表")).toBeTruthy();
      expect(screen.getByText("当前任务：补全报表")).toBeTruthy();
    });

    await userEvent.clear(screen.getByLabelText("AI 输入"));
    await userEvent.type(screen.getByLabelText("AI 输入"), "增加周报导出页面");
    await userEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/projects/project_web/ai-chat",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ prompt: "增加周报导出页面", mode: "run" })
        })
      );
      expect(screen.getByText("assistant_thought")).toBeTruthy();
      expect(screen.getByText("planning_result")).toBeTruthy();
      expect(screen.getByText("command_suggestion")).toBeTruthy();
      expect(screen.getByText("code_reference")).toBeTruthy();
      expect(screen.getByText("runtime_command")).toBeTruthy();
      expect(screen.getByText("runtime_output")).toBeTruthy();
      expect(screen.getByRole("tab", { name: "输出" }).getAttribute("aria-selected")).toBe("true");
      expect(screen.getByText("# Follow-up task")).toBeTruthy();
      expect(screen.getByText(/followup exec completed/)).toBeTruthy();
      expect(screen.getByText(/exitCode=0/)).toBeTruthy();
    });
  });

  it("sends project-level AI chat and selects the generated task", async () => {
    const chatTask = {
      ...task,
      taskId: "task_project_chat",
      title: "AI 对话：补全登录页",
      prompt: "补全登录页",
      status: "succeeded" as const,
      sandboxId: "sandbox_project_chat" as const,
      verificationStatus: "passed" as const,
      createdAt: "2026-04-29T06:00:00.000Z",
      updatedAt: "2026-04-29T06:00:03.000Z"
    };
    const projectAiChatResult = {
      project,
      task: chatTask,
      tasks: [chatTask, task],
      mode: "run" as const,
      planning: {
        mode: "rule-based",
        prompt: "补全登录页",
        strategy: "html_scaffold",
        steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
        command: "printf '<!doctype html><html><body><h1>Login</h1></body></html>' > index.html"
      },
      sandbox: {
        sandboxId: "sandbox_project_chat",
        created: true
      },
      execution: {
        command: "printf '<!doctype html><html><body><h1>Login</h1></body></html>' > index.html",
        exitCode: 0,
        stdout: "project chat completed",
        stderr: "",
        durationMs: 4,
        truncated: false
      }
    };

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === undefined) {
        return new Response(JSON.stringify({ projects: [project] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === undefined) {
        return new Response(JSON.stringify({ tasks: [task] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(JSON.stringify({ task, messages: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/ai-chat" && init?.method === "POST") {
        return new Response(JSON.stringify(projectAiChatResult), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_project_chat/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task: chatTask,
            messages: [
              {
                messageId: "msg_project_chat_1",
                taskId: "task_project_chat",
                role: "user",
                kind: "prompt",
                content: "补全登录页",
                createdAt: "2026-04-29T06:00:00.000Z"
              },
              {
                messageId: "msg_project_chat_2",
                taskId: "task_project_chat",
                role: "system",
                kind: "result",
                content: "exitCode=0 | stdout=project chat completed | stderr=<empty>",
                createdAt: "2026-04-29T06:00:03.000Z"
              },
              {
                messageId: "msg_project_chat_3",
                taskId: "task_project_chat",
                role: "system",
                kind: "result",
                content: "deployment ready | target=k8s-sandbox | message=发布完成",
                createdAt: "2026-04-29T06:00:04.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_project_chat/logs?limit=50") {
        return new Response(
          JSON.stringify({
            task: chatTask,
            sandbox: { sandboxId: "sandbox_project_chat" },
            logs: [{ message: "project chat log completed" }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_project_chat/files/list?path=.") {
        return new Response(
          JSON.stringify({
            task: chatTask,
            sandbox: { sandboxId: "sandbox_project_chat" },
            files: {
              path: "/workspace",
              items: [{ name: "index.html", isDir: false, size: 42, modTime: "2026-04-29T06:00:04Z" }]
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_project_chat/files/read?path=index.html") {
        return new Response(
          JSON.stringify({
            task: chatTask,
            sandbox: { sandboxId: "sandbox_project_chat" },
            file: {
              path: "/workspace/index.html",
              content: "<h1>Login</h1>"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_project_chat/deployments?limit=20") {
        return new Response(JSON.stringify({ task: chatTask, deployments: [] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "销售助手" })).toBeTruthy();
    });

    await userEvent.clear(screen.getByLabelText("AI 输入"));
    await userEvent.type(screen.getByLabelText("AI 输入"), "补全登录页");
    await userEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/projects/project_web/ai-chat",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ prompt: "补全登录页", mode: "run" })
        })
      );
      expect(screen.getByText("当前任务：AI 对话：补全登录页")).toBeTruthy();
      expect(screen.getByText("user_message")).toBeTruthy();
      expect(screen.getAllByText("runtime_output").length).toBeGreaterThan(0);
      expect(screen.getByText("deployment_event")).toBeTruthy();
      expect(screen.getByRole("tab", { name: "部署" }).getAttribute("aria-selected")).toBe("true");
      expect(screen.getAllByText(/project chat completed/).length).toBeGreaterThan(0);
      expect(screen.getByText(/project chat log completed/)).toBeTruthy();
      expect(screen.getByText("<h1>Login</h1>")).toBeTruthy();
    });
  });

  it("generates AI planning without executing command immediately", async () => {
    const planResult = {
      task: task,
      planning: {
        mode: "rule-based",
        prompt: "生成一个预览页面",
        strategy: "html_scaffold",
        steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
        command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html"
      }
    };
    const runCommandResult = {
      task: {
        ...task,
        status: "succeeded" as const
      },
      sandbox: {
        sandboxId: "sandbox_plan_confirm",
        created: false
      },
      execution: {
        command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html",
        exitCode: 0,
        stdout: "planned run ok",
        stderr: "",
        durationMs: 6,
        truncated: false
      }
    };

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === undefined) {
        return new Response(JSON.stringify({ projects: [project] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === undefined) {
        return new Response(JSON.stringify({ tasks: [task] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task,
            messages: [
              {
                messageId: "msg_1",
                taskId: "task_initial",
                role: "user",
                kind: "prompt",
                content: "生成一个预览页面",
                createdAt: "2026-04-28T14:00:00.000Z"
              },
              {
                messageId: "msg_2",
                taskId: "task_initial",
                role: "assistant",
                kind: "plan",
                content: "strategy=html_scaffold | command=printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html",
                createdAt: "2026-04-28T14:00:01.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/ai-plan" && init?.method === "POST") {
        return new Response(JSON.stringify(planResult), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/run-command" && init?.method === "POST") {
        return new Response(JSON.stringify(runCommandResult), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("生成初始版本")).toBeTruthy();
    });

    await userEvent.clear(screen.getByLabelText("AI 输入"));
    await userEvent.type(screen.getByLabelText("AI 输入"), "生成一个预览页面");
    await userEvent.click(screen.getByText("高级调试"));
    await userEvent.click(screen.getByRole("button", { name: "仅生成计划" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/tasks/task_initial/ai-plan", expect.anything());
      expect(screen.getByText(/strategy: html_scaffold/)).toBeTruthy();
      expect(screen.getByText("计划待确认：可编辑命令后执行")).toBeTruthy();
      expect(screen.getAllByText(/index\.html/).length).toBeGreaterThan(0);
    });

    expect(fetchMock).not.toHaveBeenCalledWith("/api/tasks/task_initial/run-command", expect.anything());

    await userEvent.click(screen.getByRole("button", { name: "执行已生成计划" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/tasks/task_initial/run-command", expect.anything());
      expect(screen.getByText("暂无待确认计划")).toBeTruthy();
      expect(screen.getByText("planned run ok")).toBeTruthy();
    });
  });

  it("shows workspace files and AI planning after running a task", async () => {
    const runTask = {
      task: {
        ...task,
        status: "succeeded" as const,
        sandboxId: "sandbox_1" as const,
        verificationStatus: "passed" as const
      },
      sandbox: {
        sandboxId: "sandbox_1",
        created: false
      },
      execution: {
        command: "printf hello-from-vibe-work",
        exitCode: 0,
        stdout: "ok",
        stderr: "",
        durationMs: 2,
        truncated: false
      }
    };
    const aiRunTask = {
      ...runTask,
      planning: {
        mode: "rule-based",
        prompt: "生成一个预览页面",
        strategy: "html_scaffold",
        steps: ["分析自然语言目标", "识别为 HTML 页面生成场景", "生成 index.html 脚手架命令"],
        command: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html"
      }
    };

    let deploymentCreated = false;
    let readmeContent = "# Sales assistant";
    let notesFileCreated = false;
    let notesFileContent = "";
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/projects" && init?.method === undefined) {
        return new Response(JSON.stringify({ projects: [project] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/tasks" && init?.method === undefined) {
        return new Response(JSON.stringify({ tasks: [task] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/tasks/task_initial/conversations?limit=100") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            messages: [
              {
                messageId: "msg_1",
                taskId: "task_initial",
                role: "assistant",
                kind: "command",
                content: "printf '<!doctype html><html><body><h1>AI Generated Page</h1></body></html>' > index.html",
                createdAt: "2026-04-28T10:01:00.000Z"
              },
              {
                messageId: "msg_2",
                taskId: "task_initial",
                role: "system",
                kind: "result",
                content: "exitCode=0 | stdout=<empty> | stderr=<empty>",
                createdAt: "2026-04-28T10:01:01.000Z"
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/run-command" && init?.method === "POST") {
        return new Response(JSON.stringify(runTask), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url === "/api/projects/project_web/ai-chat" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            project,
            task: aiRunTask.task,
            tasks: [aiRunTask.task],
            mode: "run",
            planning: aiRunTask.planning,
            sandbox: aiRunTask.sandbox,
            execution: aiRunTask.execution
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/logs?limit=50") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            logs: [{ message: "exec completed" }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/files/list?path=.") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            files: {
              path: "/workspace",
              items: notesFileCreated
                ? [
                    { name: "README.md", isDir: false, size: readmeContent.length, modTime: "2026-04-28T10:00:00Z" },
                    { name: "NOTES.md", isDir: false, size: notesFileContent.length, modTime: "2026-04-28T10:00:01Z" },
                    { name: "src", isDir: true, size: 0, modTime: "2026-04-28T10:00:00Z" }
                  ]
                : [
                    { name: "README.md", isDir: false, size: readmeContent.length, modTime: "2026-04-28T10:00:00Z" },
                    { name: "src", isDir: true, size: 0, modTime: "2026-04-28T10:00:00Z" }
                  ]
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/files/read?path=README.md") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            file: {
              path: "/workspace/README.md",
              content: readmeContent
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/files/read?path=NOTES.md") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            file: {
              path: "/workspace/NOTES.md",
              content: notesFileContent
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/files/write" && init?.method === "POST") {
        const body = JSON.parse(init.body as string) as { path: string; content: string };
        if (body.path === "README.md") {
          readmeContent = body.content;
        }
        if (body.path === "NOTES.md") {
          notesFileCreated = true;
          notesFileContent = body.content;
        }
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            file: {
              path: `/workspace/${body.path}`,
              written: true
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/preview?path=index.html") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            sandbox: { sandboxId: "sandbox_1" },
            preview: {
              status: "ready",
              entryPath: "index.html",
              contentType: "text/html",
              html: "<!doctype html><h1>Sales preview</h1>"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/deploy" && init?.method === "POST") {
        deploymentCreated = true;
        return new Response(
          JSON.stringify({
            task: runTask.task,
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
                planPath: "docs/superpowers/plans/deploy-audit-plan.md",
                summaryPath: "docs/summaries/deploy-audit-summary.md",
                commitHash: "commit_from_deploy_panel"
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
            task: runTask.task,
            deployments: deploymentCreated
              ? [
                  {
                    deploymentId: "deploy_2",
                    taskId: "task_initial",
                    sandboxId: "sandbox_1",
                    target: "k8s-sandbox",
                    status: "ready",
                    message: "deployment placeholder completed second",
                    logs: ["publish second placeholder release"],
                    previewPath: "index.html",
                    taskSnapshot: {
                      taskStatus: "succeeded",
                      verificationStatus: "passed",
                      planPath: "docs/superpowers/plans/deploy-audit-plan-second.md",
                      summaryPath: "docs/summaries/deploy-audit-summary-second.md",
                      commitHash: "commit_from_deploy_panel_second"
                    },
                    createdAt: "2026-04-28T11:41:00.000Z",
                    updatedAt: "2026-04-28T11:41:00.000Z"
                  },
                  {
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
                      planPath: "docs/superpowers/plans/deploy-audit-plan.md",
                      summaryPath: "docs/summaries/deploy-audit-summary.md",
                      commitHash: "commit_from_deploy_panel"
                    },
                    createdAt: "2026-04-28T11:40:00.000Z",
                    updatedAt: "2026-04-28T11:40:00.000Z"
                  }
                ]
              : []
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url === "/api/tasks/task_initial/deployments/deploy_2") {
        return new Response(
          JSON.stringify({
            task: runTask.task,
            deployment: {
              deploymentId: "deploy_2",
              taskId: "task_initial",
              sandboxId: "sandbox_1",
              target: "k8s-sandbox",
              status: "ready",
              message: "deployment detail payload for deploy_2",
              logs: ["detail-log-2"],
              previewPath: "index.html",
              taskSnapshot: {
                taskStatus: "succeeded",
                verificationStatus: "passed",
                planPath: "docs/superpowers/plans/deploy-audit-plan-second.md",
                summaryPath: "docs/summaries/deploy-audit-summary-second.md",
                commitHash: "commit_from_deploy_panel_second"
              },
              createdAt: "2026-04-28T11:41:00.000Z",
              updatedAt: "2026-04-28T11:41:00.000Z"
            }
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ code: "UNEXPECTED" }), { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "销售助手" })).toBeTruthy();
      expect(screen.getByText("生成初始版本")).toBeTruthy();
    });

    await userEvent.clear(screen.getByLabelText("AI 输入"));
    await userEvent.type(screen.getByLabelText("AI 输入"), "生成一个预览页面");
    await userEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /README\.md/ })).toBeTruthy();
      expect(screen.getByDisplayValue("# Sales assistant")).toBeTruthy();
      expect(screen.getByText(/html_scaffold/)).toBeTruthy();
      expect(screen.getAllByText(/index\.html/).length).toBeGreaterThanOrEqual(1);
    });

    const editor = screen.getByDisplayValue("# Sales assistant");
    await userEvent.clear(editor);
    await userEvent.type(editor, "# Sales assistant v2");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(screen.getByDisplayValue("# Sales assistant v2")).toBeTruthy();
    });

    await userEvent.type(screen.getByPlaceholderText("新建文件路径，例如 src/main.ts"), "NOTES.md");
    await userEvent.click(screen.getByRole("button", { name: "新建" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /NOTES\.md/ })).toBeTruthy();
    });

    await userEvent.click(screen.getByRole("button", { name: "预览" }));

    await waitFor(() => {
      const frame = screen.getByTitle("任务预览");
      expect(frame.getAttribute("srcdoc")).toContain("Sales preview");
    });

    await userEvent.click(screen.getByRole("button", { name: "部署" }));

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "部署" }).getAttribute("aria-selected")).toBe("true");
      expect(screen.getByText("deployment placeholder completed")).toBeTruthy();
      expect(screen.getByText("publish placeholder release")).toBeTruthy();
      expect(screen.getByText("部署历史（2）")).toBeTruthy();
      expect(screen.getAllByText("deploy_1").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText(/commit_from_deploy_panel/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/docs\/summaries\/deploy-audit-summary\.md/)).toBeTruthy();
    });

    await userEvent.click(screen.getByRole("button", { name: "deploy_2" }));

    await waitFor(() => {
      expect(screen.getByText("deployment detail payload for deploy_2")).toBeTruthy();
      expect(screen.getByText("detail-log-2")).toBeTruthy();
      expect(screen.getAllByText(/commit_from_deploy_panel_second/).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(/docs\/summaries\/deploy-audit-summary-second\.md/)).toBeTruthy();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/tasks/task_initial/files/write", expect.anything());
  });
});

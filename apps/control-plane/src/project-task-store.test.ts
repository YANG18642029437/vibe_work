import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "./errors.js";
import { ProjectTaskStore } from "./project-task-store.js";

test("ProjectTaskStore creates and lists projects", () => {
  const store = new ProjectTaskStore();

  const project = store.createProject({
    name: "网页应用实验",
    type: "web_app",
    prompt: "创建一个任务管理网页应用"
  });

  assert.match(project.projectId, /^project_/);
  assert.equal(project.name, "网页应用实验");
  assert.equal(project.type, "web_app");
  assert.equal(project.prompt, "创建一个任务管理网页应用");
  assert.equal(store.getProject(project.projectId), project);
  assert.deepEqual(store.listProjects(), [project]);
});

test("ProjectTaskStore creates tasks for a project", () => {
  const store = new ProjectTaskStore();
  const project = store.createProject({
    name: "智能体实验",
    type: "agent",
    prompt: "创建一个数据分析智能体"
  });

  const task = store.createTask(project.projectId, {
    title: "生成初始版本",
    prompt: "按项目需求生成第一版实现"
  });

  assert.match(task.taskId, /^task_/);
  assert.equal(task.projectId, project.projectId);
  assert.equal(task.status, "pending");
  assert.equal(task.verificationStatus, "not_run");
  assert.equal(task.planPath, null);
  assert.equal(task.summaryPath, null);
  assert.equal(task.sandboxId, null);
  assert.equal(task.commitHash, null);
  assert.equal(store.getTask(task.taskId), task);
  assert.deepEqual(store.listTasksByProject(project.projectId), [task]);
});

test("ProjectTaskStore rejects task creation for missing project", () => {
  const store = new ProjectTaskStore();

  assert.throws(
    () => store.createTask("project_missing", { title: "任务", prompt: "执行任务" }),
    (error) => error instanceof AppError && error.code === "PROJECT_NOT_FOUND"
  );
});

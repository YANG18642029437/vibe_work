import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";
import type { ProjectRecord, ProjectType, TaskRecord } from "./types.js";

export interface CreateProjectInput {
  name: string;
  type: ProjectType;
  prompt: string;
}

export interface CreateTaskInput {
  title: string;
  prompt: string;
}

const makeId = (prefix: string): string => `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

export class ProjectTaskStore {
  private readonly projects = new Map<string, ProjectRecord>();
  private readonly tasks = new Map<string, TaskRecord>();

  public createProject(input: CreateProjectInput): ProjectRecord {
    const now = new Date().toISOString();
    const project: ProjectRecord = {
      projectId: makeId("project"),
      name: input.name,
      type: input.type,
      prompt: input.prompt,
      createdAt: now,
      updatedAt: now
    };

    this.projects.set(project.projectId, project);
    return project;
  }

  public listProjects(): ProjectRecord[] {
    return Array.from(this.projects.values());
  }

  public getProject(projectId: string): ProjectRecord | undefined {
    return this.projects.get(projectId);
  }

  public createTask(projectId: string, input: CreateTaskInput): TaskRecord {
    if (!this.projects.has(projectId)) {
      throw new AppError("PROJECT_NOT_FOUND", `project ${projectId} does not exist`, 404);
    }

    const now = new Date().toISOString();
    const task: TaskRecord = {
      taskId: makeId("task"),
      projectId,
      title: input.title,
      status: "pending",
      prompt: input.prompt,
      planPath: null,
      summaryPath: null,
      sandboxId: null,
      verificationStatus: "not_run",
      commitHash: null,
      createdAt: now,
      updatedAt: now
    };

    this.tasks.set(task.taskId, task);
    return task;
  }

  public listTasksByProject(projectId: string): TaskRecord[] {
    if (!this.projects.has(projectId)) {
      throw new AppError("PROJECT_NOT_FOUND", `project ${projectId} does not exist`, 404);
    }

    return Array.from(this.tasks.values()).filter((task) => task.projectId === projectId);
  }

  public getTask(taskId: string): TaskRecord | undefined {
    return this.tasks.get(taskId);
  }
}

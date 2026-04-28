import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";
import type { ProjectRecord, ProjectType, TaskRecord, TaskStatus, VerificationStatus } from "./types.js";

export interface CreateProjectInput {
  name: string;
  type: ProjectType;
  prompt: string;
}

export interface CreateTaskInput {
  title: string;
  prompt: string;
}

export interface UpdateTaskInput {
  status?: TaskStatus;
  planPath?: string | null;
  summaryPath?: string | null;
  sandboxId?: string | null;
  verificationStatus?: VerificationStatus;
  commitHash?: string | null;
}

const makeId = (prefix: string): string => `${prefix}_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

const nextTimestamp = (previousTimestamp: string): string => {
  const now = new Date();
  const previous = new Date(previousTimestamp);
  if (now.getTime() <= previous.getTime()) {
    return new Date(previous.getTime() + 1).toISOString();
  }
  return now.toISOString();
};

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

  public updateTask(taskId: string, input: UpdateTaskInput): TaskRecord {
    const existing = this.tasks.get(taskId);
    if (!existing) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    const updated: TaskRecord = {
      ...existing,
      ...input,
      updatedAt: nextTimestamp(existing.updatedAt)
    };

    this.tasks.set(taskId, updated);
    return updated;
  }
}

import { AppError } from "./errors.js";
import type { ProjectTaskStore } from "./project-task-store.js";
import type { SandboxStore } from "./sandbox-store.js";
import type { TaskConversationStore } from "./task-conversation-store.js";
import type { SandboxRecord, TaskRecord } from "./types.js";
import type { SandboxManager } from "./server-context.js";

export interface RuntimeExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  truncated: boolean;
}

export interface RuntimeFileReadResult {
  path: string;
  content: string;
}

interface ExecuteTaskCommandOptions {
  command: string;
  timeoutMs: number;
  image?: string;
  ttlSeconds?: number;
  requestedSandboxId?: string;
  commandRole?: "user" | "assistant";
}

interface TaskWithSandbox {
  task: TaskRecord;
  sandbox: SandboxRecord;
}

interface TaskExecutionServiceOptions {
  projectTaskStore: ProjectTaskStore;
  sandboxStore: SandboxStore;
  sandboxManager: SandboxManager;
  taskConversationStore: TaskConversationStore;
  resolveSandboxRecord: (sandboxId: string) => SandboxRecord;
}

export const createTaskExecutionService = (options: TaskExecutionServiceOptions) => {
  const { projectTaskStore, sandboxStore, sandboxManager, taskConversationStore, resolveSandboxRecord } = options;

  const resolveTaskWithSandbox = (taskId: string): TaskWithSandbox => {
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }
    if (!task.sandboxId) {
      throw new AppError("TASK_SANDBOX_NOT_BOUND", `task ${taskId} is not bound to a sandbox`, 409);
    }
    const sandbox = resolveSandboxRecord(task.sandboxId);
    return { task, sandbox };
  };

  const executeTaskCommand = async (
    taskId: string,
    executeOptions: ExecuteTaskCommandOptions
  ): Promise<{
    task: TaskRecord;
    sandbox: {
      sandboxId: string;
      created: boolean;
    };
    execution: RuntimeExecResult & {
      command: string;
    };
  }> => {
    const task = projectTaskStore.getTask(taskId);
    if (!task) {
      throw new AppError("TASK_NOT_FOUND", `task ${taskId} does not exist`, 404);
    }

    let record: SandboxRecord | undefined;
    let createdSandbox = false;

    try {
      if (executeOptions.requestedSandboxId !== undefined) {
        record = resolveSandboxRecord(executeOptions.requestedSandboxId);
      } else {
        record = await sandboxManager.createSandbox(executeOptions.image, executeOptions.ttlSeconds);
        sandboxStore.save(record);
        createdSandbox = true;
      }

      projectTaskStore.updateTask(task.taskId, {
        status: "running",
        sandboxId: record.sandboxId,
        verificationStatus: "not_run"
      });
      taskConversationStore.append({
        taskId,
        role: executeOptions.commandRole ?? "user",
        kind: "command",
        content: executeOptions.command
      });

      const execution = await sandboxManager.callRuntime<RuntimeExecResult>(record, "/exec", {
        method: "POST",
        timeoutMs: executeOptions.timeoutMs,
        body: {
          command: executeOptions.command,
          timeoutMs: executeOptions.timeoutMs
        }
      });
      const succeeded = execution.exitCode === 0;
      const updatedTask = projectTaskStore.updateTask(task.taskId, {
        status: succeeded ? "succeeded" : "failed",
        verificationStatus: succeeded ? "passed" : "failed",
        sandboxId: record.sandboxId
      });
      const stdoutPreview = execution.stdout.trim().slice(0, 200);
      const stderrPreview = execution.stderr.trim().slice(0, 200);
      const resultSummary = [
        `exitCode=${execution.exitCode}`,
        stdoutPreview.length > 0 ? `stdout=${stdoutPreview}` : "stdout=<empty>",
        stderrPreview.length > 0 ? `stderr=${stderrPreview}` : "stderr=<empty>"
      ].join(" | ");
      taskConversationStore.append({
        taskId,
        role: "system",
        kind: "result",
        content: resultSummary
      });

      return {
        task: updatedTask,
        sandbox: {
          sandboxId: record.sandboxId,
          created: createdSandbox
        },
        execution: {
          command: executeOptions.command,
          ...execution
        }
      };
    } catch (error) {
      if (!(error instanceof AppError && error.code === "SANDBOX_NOT_FOUND")) {
        projectTaskStore.updateTask(task.taskId, {
          status: "failed",
          sandboxId: record?.sandboxId ?? task.sandboxId,
          verificationStatus: "failed"
        });
      }
      throw error;
    }
  };

  return {
    resolveTaskWithSandbox,
    executeTaskCommand
  };
};

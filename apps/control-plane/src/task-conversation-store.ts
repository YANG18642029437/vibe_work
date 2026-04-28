import { randomUUID } from "node:crypto";

export type TaskConversationRole = "user" | "assistant" | "system";
export type TaskConversationKind = "prompt" | "plan" | "command" | "result";

export interface TaskConversationMessage {
  messageId: string;
  taskId: string;
  role: TaskConversationRole;
  kind: TaskConversationKind;
  content: string;
  createdAt: string;
}

interface AppendTaskConversationInput {
  taskId: string;
  role: TaskConversationRole;
  kind: TaskConversationKind;
  content: string;
}

const createMessageId = (): string => `msg_${randomUUID().replaceAll("-", "").slice(0, 12)}`;

export class TaskConversationStore {
  private readonly messagesByTask = new Map<string, TaskConversationMessage[]>();

  public append(input: AppendTaskConversationInput): TaskConversationMessage {
    const message: TaskConversationMessage = {
      messageId: createMessageId(),
      taskId: input.taskId,
      role: input.role,
      kind: input.kind,
      content: input.content,
      createdAt: new Date().toISOString()
    };
    const history = this.messagesByTask.get(input.taskId) ?? [];
    this.messagesByTask.set(input.taskId, [...history, message]);
    return message;
  }

  public list(taskId: string, limit = 100): TaskConversationMessage[] {
    const history = this.messagesByTask.get(taskId) ?? [];
    const clampedLimit = Math.max(1, Math.min(limit, 200));
    return history.slice(Math.max(0, history.length - clampedLimit));
  }
}

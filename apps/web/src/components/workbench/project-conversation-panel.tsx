import { Bot, Play, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { statusLabels, taskBadgeVariant, verificationLabels, verifyBadgeVariant } from "@/lib/workbench/constants";
import type { AiRunResult, ProjectRecord, TaskConversationMessage, TaskRecord } from "@/types/workbench";

interface ProjectConversationPanelProps {
  selectedProject: ProjectRecord | null;
  selectedTask: TaskRecord | null;
  aiPrompt: string;
  command: string;
  aiPlanning: AiRunResult["planning"] | null;
  planPending: boolean;
  conversationMessages: TaskConversationMessage[];
  busy: boolean;
  onAiPromptChange: (value: string) => void;
  onCommandChange: (value: string) => void;
  onRunTask: () => void;
  onSendProjectMessage: () => void;
  onConfirmPlannedTaskExecution: () => void;
  onPlanTaskWithAi: () => void;
  onRunTaskWithAi: () => void;
}

const messageTone = (message: TaskConversationMessage): string => {
  if (message.role === "user") {
    return "bg-background";
  }
  if (message.kind === "result") {
    return "bg-muted";
  }
  return "bg-card";
};

export const ProjectConversationPanel = ({
  selectedProject,
  selectedTask,
  aiPrompt,
  command,
  aiPlanning,
  planPending,
  conversationMessages,
  busy,
  onAiPromptChange,
  onCommandChange,
  onRunTask,
  onSendProjectMessage,
  onConfirmPlannedTaskExecution,
  onPlanTaskWithAi,
  onRunTaskWithAi
}: ProjectConversationPanelProps) => (
  <section className="flex min-h-[720px] flex-col rounded-xl border border-border bg-muted/30" aria-label="项目对话">
    <header className="flex flex-col gap-3 border-b border-border bg-background p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate font-heading text-xl font-medium leading-snug">{selectedProject?.name ?? "等待项目"}</h1>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{selectedProject ? selectedProject.prompt : "选择或创建一个项目。"}</p>
          <p className="mt-2 text-sm text-muted-foreground">当前任务：{selectedTask?.title ?? "未选择任务"}</p>
        </div>
        <Badge variant="secondary">自动</Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={selectedTask ? taskBadgeVariant(selectedTask.status) : "outline"}>
          {selectedTask ? statusLabels[selectedTask.status] : "无任务"}
        </Badge>
        <Badge variant={selectedTask ? verifyBadgeVariant(selectedTask.verificationStatus) : "outline"}>
          {selectedTask ? verificationLabels[selectedTask.verificationStatus] : "未验证"}
        </Badge>
        {selectedTask?.sandboxId ? <Badge variant="secondary">sandbox: {selectedTask.sandboxId}</Badge> : <Badge variant="outline">未创建 sandbox</Badge>}
      </div>
    </header>

    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      {conversationMessages.length > 0 ? (
        conversationMessages.map((message) => (
          <article key={message.messageId} className={`rounded-lg border border-border p-3 text-xs ${messageTone(message)}`}>
            <p className="mb-2 text-[11px] text-muted-foreground">
              {message.role} · {message.kind} · {message.createdAt}
            </p>
            <pre className="whitespace-pre-wrap break-words">{message.content}</pre>
          </article>
        ))
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot />
              项目对话
            </CardTitle>
            <CardDescription>欢迎使用扣子式编程，可以在此输入你的要求。</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            这里会显示 prompt、planning、command、result 等对话事件。
          </CardContent>
        </Card>
      )}

      {aiPlanning ? (
        <article className="rounded-lg border border-border bg-background p-3 text-sm">
          <div className="mb-2 flex items-center gap-2">
            <Sparkles />
            <strong>AI 规划</strong>
            <Badge variant="secondary">{aiPlanning.mode}</Badge>
          </div>
          <p>strategy: {aiPlanning.strategy}</p>
          <p className="mt-1 text-muted-foreground">prompt: {aiPlanning.prompt}</p>
          <ol className="mt-2 flex flex-col gap-1 pl-5 text-muted-foreground">
            {aiPlanning.steps.map((step) => (
              <li key={step} className="list-decimal">
                {step}
              </li>
            ))}
          </ol>
          <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{aiPlanning.command}</pre>
        </article>
      ) : null}
    </div>

    <footer className="border-t border-border bg-background p-3">
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
        <label className="flex flex-col gap-2 text-sm">
          <span>AI 输入</span>
          <Textarea
            value={aiPrompt}
            rows={4}
            placeholder="欢迎使用扣子编程，可以在此输入你的要求。"
            onChange={(event) => onAiPromptChange(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          <span>命令</span>
          <Input value={command} onChange={(event) => onCommandChange(event.target.value)} />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={!selectedProject || aiPrompt.trim().length === 0 || busy} onClick={onSendProjectMessage}>
            <Send data-icon="inline-start" />
            发送
          </Button>
          <Button type="button" variant="outline" disabled={!selectedTask || busy} onClick={onPlanTaskWithAi}>
            <Sparkles data-icon="inline-start" />
            AI 生成计划
          </Button>
          <Button type="button" disabled={!selectedTask || !planPending || busy} onClick={onConfirmPlannedTaskExecution}>
            <Play data-icon="inline-start" />
            确认并执行计划
          </Button>
          <Button type="button" variant="outline" disabled={!selectedTask || busy} onClick={onRunTaskWithAi}>
            <Send data-icon="inline-start" />
            AI 执行
          </Button>
          <Button type="button" variant="secondary" disabled={!selectedTask || busy} onClick={onRunTask}>
            <Play data-icon="inline-start" />
            运行任务
          </Button>
        </div>
        <Separator />
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2 text-xs">
          <span>{planPending ? "计划待确认：可编辑命令后执行" : "暂无待确认计划"}</span>
          <Badge variant={planPending ? "secondary" : "outline"}>{planPending ? "待确认" : "空闲"}</Badge>
        </div>
      </div>
    </footer>
  </section>
);

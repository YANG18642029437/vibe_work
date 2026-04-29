import type { FormEvent } from "react";
import { Eye, FileText, Play, Plus, Rocket, ScrollText, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { statusLabels, taskBadgeVariant, verificationLabels, verifyBadgeVariant } from "@/lib/workbench/constants";
import { formatNullableText } from "@/lib/workbench/formatters";
import type {
  AiRunResult,
  ProjectRecord,
  RunCommandResult,
  TaskConversationMessage,
  TaskDeploymentRecord,
  TaskPreviewResult,
  TaskRecord,
  WorkspaceFileItem
} from "@/types/workbench";

interface ProjectWorkbenchPanelProps {
  selectedProject: ProjectRecord | null;
  selectedTask: TaskRecord | null;
  tasks: TaskRecord[];
  newTaskTitle: string;
  newTaskPrompt: string;
  canCreateTask: boolean;
  aiPrompt: string;
  command: string;
  aiPlanning: AiRunResult["planning"] | null;
  planPending: boolean;
  conversationMessages: TaskConversationMessage[];
  execution: RunCommandResult | null;
  logsText: string;
  taskPreview: TaskPreviewResult | null;
  previewBusy: boolean;
  latestDeployment: TaskDeploymentRecord | null;
  deploymentHistory: TaskDeploymentRecord[];
  selectedDeploymentId: string | null;
  deploymentDetailBusy: boolean;
  deployBusy: boolean;
  workspaceRootPath: string;
  workspaceFiles: WorkspaceFileItem[];
  selectedFilePath: string | null;
  selectedFileContent: string;
  fileBusy: boolean;
  error: string | null;
  busy: boolean;
  onOpenPreview: () => void;
  onDeployTask: () => void;
  onCreateTask: (event: FormEvent<HTMLFormElement>) => void;
  onNewTaskTitleChange: (value: string) => void;
  onNewTaskPromptChange: (value: string) => void;
  onSelectTask: (taskId: string) => void;
  onAiPromptChange: (value: string) => void;
  onCommandChange: (value: string) => void;
  onRunTask: () => void;
  onConfirmPlannedTaskExecution: () => void;
  onPlanTaskWithAi: () => void;
  onRunTaskWithAi: () => void;
  onSelectDeployment: (taskId: string, deploymentId: string) => void;
  onOpenWorkspaceFile: (taskId: string, filePath: string) => void;
}

export const ProjectWorkbenchPanel = ({
  selectedProject,
  selectedTask,
  tasks,
  newTaskTitle,
  newTaskPrompt,
  canCreateTask,
  aiPrompt,
  command,
  aiPlanning,
  planPending,
  conversationMessages,
  execution,
  logsText,
  taskPreview,
  latestDeployment,
  deploymentHistory,
  selectedDeploymentId,
  deploymentDetailBusy,
  deployBusy,
  previewBusy,
  workspaceRootPath,
  workspaceFiles,
  selectedFilePath,
  selectedFileContent,
  fileBusy,
  error,
  busy,
  onOpenPreview,
  onDeployTask,
  onCreateTask,
  onNewTaskTitleChange,
  onNewTaskPromptChange,
  onSelectTask,
  onAiPromptChange,
  onCommandChange,
  onRunTask,
  onConfirmPlannedTaskExecution,
  onPlanTaskWithAi,
  onRunTaskWithAi,
  onSelectDeployment,
  onOpenWorkspaceFile
}: ProjectWorkbenchPanelProps) => (
  <section className="flex flex-col gap-4" aria-label="项目工作台">
    <Card>
      <CardHeader className="pb-3">
        <h1 className="font-heading text-xl font-medium leading-snug">{selectedProject?.name ?? "等待项目"}</h1>
        <CardDescription>{selectedProject ? selectedProject.prompt : "选择或创建一个项目。"}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={!selectedTask?.sandboxId || previewBusy} onClick={onOpenPreview}>
          <Eye data-icon="inline-start" />
          预览
        </Button>
        <Button variant="outline" disabled={!selectedTask?.sandboxId || deployBusy} onClick={onDeployTask}>
          <Rocket data-icon="inline-start" />
          部署
        </Button>
      </CardContent>
    </Card>

    <div className="grid gap-4 xl:grid-cols-2">
      <Card aria-label="任务">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ScrollText className="size-4" />
            任务
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <form className="flex flex-col gap-2 rounded-lg border border-border p-3" onSubmit={onCreateTask}>
            <label className="flex flex-col gap-1 text-sm">
              <span>任务标题</span>
              <Input value={newTaskTitle} onChange={(event) => onNewTaskTitleChange(event.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>任务需求</span>
              <Textarea rows={2} value={newTaskPrompt} onChange={(event) => onNewTaskPromptChange(event.target.value)} />
            </label>
            <Button type="submit" size="sm" disabled={!canCreateTask}>
              <Plus data-icon="inline-start" />
              创建任务
            </Button>
          </form>
          {tasks.map((task) => (
            <Button
              key={task.taskId}
              type="button"
              variant={selectedTask?.taskId === task.taskId ? "secondary" : "ghost"}
              className="h-auto flex-col items-start gap-2 rounded-lg border border-border px-3 py-3 text-left"
              onClick={() => onSelectTask(task.taskId)}
            >
              <span className="w-full">
                <strong>{task.title}</strong>
                <span className="mt-1 block text-sm text-muted-foreground">{task.prompt}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                <Badge variant={taskBadgeVariant(task.status)}>{statusLabels[task.status]}</Badge>
                <Badge variant={verifyBadgeVariant(task.verificationStatus)}>{verificationLabels[task.verificationStatus]}</Badge>
              </span>
            </Button>
          ))}
          {tasks.length === 0 ? <p className="text-sm text-muted-foreground">暂无任务</p> : null}
        </CardContent>
      </Card>

      <Card aria-label="命令">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Terminal className="size-4" />
            执行
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">当前任务：{selectedTask?.title ?? "未选择任务"}</p>
          <label className="flex flex-col gap-2 text-sm">
            <span>AI 输入</span>
            <Textarea value={aiPrompt} rows={3} onChange={(event) => onAiPromptChange(event.target.value)} />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            <span>命令</span>
            <Input value={command} onChange={(event) => onCommandChange(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!selectedTask || busy} onClick={onRunTask}>
              <Play data-icon="inline-start" />
              运行任务
            </Button>
            <Button type="button" disabled={!selectedTask || !planPending || busy} onClick={onConfirmPlannedTaskExecution}>
              <Play data-icon="inline-start" />
              确认并执行计划
            </Button>
            <Button type="button" variant="outline" disabled={!selectedTask || busy} onClick={onPlanTaskWithAi}>
              <Terminal data-icon="inline-start" />
              AI 生成计划
            </Button>
            <Button type="button" variant="outline" disabled={!selectedTask || busy} onClick={onRunTaskWithAi}>
              <Terminal data-icon="inline-start" />
              AI 执行
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted px-3 py-2 text-xs">
            <span>{planPending ? "计划待确认：可编辑命令后执行" : "暂无待确认计划"}</span>
            <Badge variant={planPending ? "secondary" : "outline"}>{planPending ? "待确认" : "空闲"}</Badge>
          </div>
          {aiPlanning ? (
            <div className="flex flex-col gap-2 text-sm">
              <p>strategy: {aiPlanning.strategy}</p>
              <p>prompt: {aiPlanning.prompt}</p>
              <pre className="overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{aiPlanning.command}</pre>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">暂无 AI 规划</p>
          )}
        </CardContent>
      </Card>
    </div>

    {error ? (
      <Card>
        <CardContent className="pt-4 text-sm text-destructive">{error}</CardContent>
      </Card>
    ) : null}

    <Card aria-label="AI 对话">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">AI 对话</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 pt-0">
        {conversationMessages.length > 0 ? (
          conversationMessages.map((message) => (
            <div key={message.messageId} className="rounded-lg border border-border bg-muted p-3 text-xs">
              <p className="mb-1 text-[11px] text-muted-foreground">
                {message.role} · {message.kind} · {message.createdAt}
              </p>
              <pre className="whitespace-pre-wrap break-words">{message.content}</pre>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">暂无对话消息</p>
        )}
      </CardContent>
    </Card>

    <Card aria-label="执行输出">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">stdout</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <pre className="min-h-24 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{execution?.execution.stdout || " "}</pre>
        {execution?.execution.stderr ? (
          <>
            <Separator className="my-3" />
            <p className="mb-2 text-sm">stderr</p>
            <pre className="min-h-16 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{execution.execution.stderr}</pre>
          </>
        ) : null}
      </CardContent>
    </Card>

    <Card aria-label="日志">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">logs</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <pre className="min-h-24 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{logsText || " "}</pre>
      </CardContent>
    </Card>

    <Card aria-label="预览">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Eye className="size-4" />
          预览
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {taskPreview?.preview.status === "ready" ? (
          <iframe className="h-[280px] w-full rounded-lg border border-border" title="任务预览" srcDoc={taskPreview.preview.html} sandbox="" />
        ) : (
          <p className="text-sm text-muted-foreground">
            {previewBusy ? "加载预览中..." : taskPreview?.preview.status === "missing" ? "暂无 index.html 预览" : "暂无预览"}
          </p>
        )}
      </CardContent>
    </Card>

    <Card aria-label="部署">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Rocket className="size-4" />
          部署
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        {latestDeployment ? (
          <>
            <p className="text-xs text-muted-foreground">{latestDeployment.deploymentId}</p>
            <div className="flex flex-wrap gap-2">
              <Badge variant={latestDeployment.status === "ready" ? "default" : "destructive"}>
                {latestDeployment.status === "ready" ? "已部署" : "部署失败"}
              </Badge>
              <Badge variant="secondary">{latestDeployment.target}</Badge>
            </div>
            <p className="text-sm">{latestDeployment.message}</p>
            <pre className="max-h-44 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{latestDeployment.logs.join("\n")}</pre>
            <div className="rounded-lg border border-border p-3 text-sm">
              <p>task: {statusLabels[latestDeployment.taskSnapshot.taskStatus]}</p>
              <p>verify: {verificationLabels[latestDeployment.taskSnapshot.verificationStatus]}</p>
              <p>commit: {formatNullableText(latestDeployment.taskSnapshot.commitHash)}</p>
              <p>plan: {formatNullableText(latestDeployment.taskSnapshot.planPath)}</p>
              <p>summary: {formatNullableText(latestDeployment.taskSnapshot.summaryPath)}</p>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{deployBusy ? "部署中..." : deploymentDetailBusy ? "加载部署详情中..." : "暂无部署记录"}</p>
        )}

        {deploymentHistory.length > 0 ? (
          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm">部署历史（{deploymentHistory.length}）</p>
            <div className="grid gap-2">
              {deploymentHistory.map((record) => (
                <Button
                  key={record.deploymentId}
                  type="button"
                  aria-label={record.deploymentId}
                  variant={selectedDeploymentId === record.deploymentId ? "secondary" : "ghost"}
                  className="h-auto flex-col items-start gap-1 rounded-md border border-border px-3 py-2 text-left"
                  onClick={() => {
                    if (!selectedTask) {
                      return;
                    }
                    onSelectDeployment(selectedTask.taskId, record.deploymentId);
                  }}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <strong>{record.deploymentId}</strong>
                    <Badge variant={record.status === "ready" ? "default" : "destructive"}>{record.status === "ready" ? "ready" : "failed"}</Badge>
                  </span>
                  <span className="text-xs text-muted-foreground">{record.createdAt}</span>
                  <span className="text-xs text-muted-foreground">{record.target}</span>
                  <span className="text-xs">commit: {formatNullableText(record.taskSnapshot.commitHash)}</span>
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>

    <Card aria-label="工作区文件">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="size-4" />
          文件
        </CardTitle>
        <CardDescription>{workspaceRootPath}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 pt-0 xl:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-2">
          {workspaceFiles.map((item) => {
            const filePath = item.name;
            const isSelected = selectedFilePath === filePath;
            return (
              <Button
                type="button"
                key={`${item.name}-${item.modTime}`}
                variant={isSelected ? "secondary" : "ghost"}
                className={cn("h-auto justify-between px-2 py-1 text-left", item.isDir && "opacity-70")}
                disabled={item.isDir || !selectedTask}
                onClick={() => {
                  if (!selectedTask || item.isDir) {
                    return;
                  }
                  onOpenWorkspaceFile(selectedTask.taskId, filePath);
                }}
              >
                <span className="truncate">{item.isDir ? `${item.name}/` : item.name}</span>
                <span className="text-xs text-muted-foreground">{item.isDir ? "目录" : `${item.size} B`}</span>
              </Button>
            );
          })}
          {workspaceFiles.length === 0 ? <p className="text-sm text-muted-foreground">{fileBusy ? "加载文件中..." : "暂无文件"}</p> : null}
        </div>
        <section aria-label="文件内容">
          <p className="mb-2 text-sm text-muted-foreground">{selectedFilePath ?? "content"}</p>
          <pre className="min-h-56 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{selectedFileContent || " "}</pre>
        </section>
      </CardContent>
    </Card>
  </section>
);

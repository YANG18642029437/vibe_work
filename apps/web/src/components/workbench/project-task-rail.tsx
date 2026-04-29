import type { FormEvent } from "react";
import { ListChecks, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { statusLabels, taskBadgeVariant, verificationLabels, verifyBadgeVariant } from "@/lib/workbench/constants";
import type { TaskRecord } from "@/types/workbench";

interface ProjectTaskRailProps {
  selectedTask: TaskRecord | null;
  tasks: TaskRecord[];
  newTaskTitle: string;
  newTaskPrompt: string;
  canCreateTask: boolean;
  onCreateTask: (event: FormEvent<HTMLFormElement>) => void;
  onNewTaskTitleChange: (value: string) => void;
  onNewTaskPromptChange: (value: string) => void;
  onSelectTask: (taskId: string) => void;
}

export const ProjectTaskRail = ({
  selectedTask,
  tasks,
  newTaskTitle,
  newTaskPrompt,
  canCreateTask,
  onCreateTask,
  onNewTaskTitleChange,
  onNewTaskPromptChange,
  onSelectTask
}: ProjectTaskRailProps) => (
  <Card aria-label="后台任务流水">
    <CardHeader className="pb-2">
      <CardTitle className="flex items-center gap-2 text-base">
        <ListChecks />
        后台任务流水
      </CardTitle>
      <CardDescription>用于记录执行阶段，主操作仍在项目对话中完成。</CardDescription>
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

      <div className="flex flex-col gap-2">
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
      </div>
    </CardContent>
  </Card>
);

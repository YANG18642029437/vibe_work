import { Eye, FileText, Folder, Play, Plus, RefreshCw, Rocket, ScrollText, Terminal } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createProjectTask,
  createProjectWithInitialTask,
  deployTask,
  listProjectTasks,
  listProjects,
  listTaskFiles,
  readTaskDeploymentDetail,
  readTaskDeploymentHistory,
  readTaskFile,
  readTaskLogs,
  readTaskPreview,
  runTaskCommand,
  runTaskWithAi
} from "./api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  AiRunResult,
  ProjectRecord,
  ProjectType,
  RunCommandResult,
  TaskDeploymentRecord,
  TaskDeploymentResult,
  TaskLogsResult,
  TaskPreviewResult,
  TaskRecord,
  WorkspaceFileItem
} from "./types";

const projectTypes: Array<{ value: ProjectType; label: string }> = [
  { value: "web_app", label: "网页应用" },
  { value: "agent", label: "智能体" },
  { value: "workflow", label: "工作流" },
  { value: "skill", label: "技能" }
];

const statusLabels: Record<TaskRecord["status"], string> = {
  pending: "待执行",
  running: "运行中",
  succeeded: "已完成",
  failed: "失败"
};

const verificationLabels: Record<TaskRecord["verificationStatus"], string> = {
  not_run: "未验证",
  passed: "验证通过",
  failed: "验证失败"
};

const formatLogs = (logs: unknown): string => {
  if (logs === null || logs === undefined) {
    return "";
  }
  if (typeof logs === "string") {
    return logs;
  }
  return JSON.stringify(logs, null, 2);
};

const formatNullableText = (value: string | null): string => value ?? "未设置";

const taskBadgeVariant = (status: TaskRecord["status"]): "default" | "secondary" | "destructive" => {
  if (status === "succeeded") {
    return "default";
  }
  if (status === "failed") {
    return "destructive";
  }
  return "secondary";
};

const verifyBadgeVariant = (status: TaskRecord["verificationStatus"]): "default" | "secondary" | "destructive" => {
  if (status === "passed") {
    return "default";
  }
  if (status === "failed") {
    return "destructive";
  }
  return "secondary";
};

export default function App() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(null);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("web_app");
  const [prompt, setPrompt] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskPrompt, setNewTaskPrompt] = useState("");
  const [taskCreateBusy, setTaskCreateBusy] = useState(false);
  const [command, setCommand] = useState("printf hello-from-vibe-work");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiPlanning, setAiPlanning] = useState<AiRunResult["planning"] | null>(null);
  const [execution, setExecution] = useState<RunCommandResult | null>(null);
  const [taskLogs, setTaskLogs] = useState<TaskLogsResult | null>(null);
  const [workspaceRootPath, setWorkspaceRootPath] = useState<string>(".");
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileItem[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [selectedFileContent, setSelectedFileContent] = useState<string>("");
  const [fileBusy, setFileBusy] = useState(false);
  const [taskPreview, setTaskPreview] = useState<TaskPreviewResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [taskDeployment, setTaskDeployment] = useState<TaskDeploymentResult | null>(null);
  const [deploymentHistory, setDeploymentHistory] = useState<TaskDeploymentRecord[]>([]);
  const [selectedDeploymentId, setSelectedDeploymentId] = useState<string | null>(null);
  const [selectedDeploymentDetail, setSelectedDeploymentDetail] = useState<TaskDeploymentRecord | null>(null);
  const [deploymentDetailBusy, setDeploymentDetailBusy] = useState(false);
  const [deployBusy, setDeployBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedTask = selectedTaskId ? tasks.find((task) => task.taskId === selectedTaskId) ?? tasks[0] ?? null : tasks[0] ?? null;
  const canCreate = projectName.trim().length > 0 && prompt.trim().length > 0 && !busy;
  const canCreateTask =
    Boolean(selectedProject) && newTaskTitle.trim().length > 0 && newTaskPrompt.trim().length > 0 && !taskCreateBusy && !busy;
  const logsText = useMemo(() => formatLogs(taskLogs?.logs), [taskLogs]);
  const historySelectedDeployment =
    selectedDeploymentId === null ? null : deploymentHistory.find((record) => record.deploymentId === selectedDeploymentId) ?? null;
  const latestDeployment = selectedDeploymentDetail ?? taskDeployment?.deployment ?? historySelectedDeployment ?? deploymentHistory[0] ?? null;

  const resetWorkspaceFiles = () => {
    setWorkspaceRootPath(".");
    setWorkspaceFiles([]);
    setSelectedFilePath(null);
    setSelectedFileContent("");
    setFileBusy(false);
  };

  const resetPreview = () => {
    setTaskPreview(null);
    setPreviewBusy(false);
  };

  const resetDeployment = () => {
    setTaskDeployment(null);
    setDeploymentHistory([]);
    setSelectedDeploymentId(null);
    setSelectedDeploymentDetail(null);
    setDeploymentDetailBusy(false);
    setDeployBusy(false);
  };

  const openWorkspaceFile = async (taskId: string, filePath: string) => {
    setFileBusy(true);
    setSelectedFilePath(filePath);
    try {
      const fileResult = await readTaskFile(taskId, filePath);
      setSelectedFileContent(fileResult.file.content);
    } finally {
      setFileBusy(false);
    }
  };

  const refreshWorkspaceFiles = async (taskId: string) => {
    setFileBusy(true);
    try {
      const filesResult = await listTaskFiles(taskId);
      setWorkspaceRootPath(filesResult.files.path);
      setWorkspaceFiles(filesResult.files.items);
      const firstRegularFile = filesResult.files.items.find((item) => !item.isDir);
      if (!firstRegularFile) {
        setSelectedFilePath(null);
        setSelectedFileContent("");
        return;
      }
      await openWorkspaceFile(taskId, firstRegularFile.name);
    } finally {
      setFileBusy(false);
    }
  };

  const openTaskPreview = async () => {
    if (!selectedTask?.sandboxId) {
      return;
    }
    setPreviewBusy(true);
    setError(null);
    try {
      setTaskPreview(await readTaskPreview(selectedTask.taskId));
    } catch (previewError) {
      setError((previewError as Error).message);
    } finally {
      setPreviewBusy(false);
    }
  };

  const deploySelectedTask = async () => {
    if (!selectedTask?.sandboxId) {
      return;
    }
    setDeployBusy(true);
    setError(null);
    try {
      const deploymentResult = await deployTask(selectedTask.taskId);
      setTaskDeployment(deploymentResult);
      const historyResult = await readTaskDeploymentHistory(selectedTask.taskId);
      setDeploymentHistory(historyResult.deployments);
      setSelectedDeploymentId(historyResult.deployments[0]?.deploymentId ?? null);
      setSelectedDeploymentDetail(null);
    } catch (deployError) {
      setError((deployError as Error).message);
    } finally {
      setDeployBusy(false);
    }
  };

  const selectTaskDeployment = async (taskId: string, deploymentId: string) => {
    setSelectedDeploymentId(deploymentId);
    setSelectedDeploymentDetail(null);
    setDeploymentDetailBusy(true);
    setError(null);
    try {
      const detailResult = await readTaskDeploymentDetail(taskId, deploymentId);
      setSelectedDeploymentDetail(detailResult.deployment);
    } catch (detailError) {
      setError((detailError as Error).message);
    } finally {
      setDeploymentDetailBusy(false);
    }
  };

  useEffect(() => {
    if (!selectedTask?.sandboxId) {
      setTaskDeployment(null);
      setDeploymentHistory([]);
      setSelectedDeploymentId(null);
      setSelectedDeploymentDetail(null);
      setDeploymentDetailBusy(false);
      return;
    }
    let cancelled = false;
    readTaskDeploymentHistory(selectedTask.taskId)
      .then((historyResult) => {
        if (!cancelled) {
          setDeploymentHistory(historyResult.deployments);
          setSelectedDeploymentId(historyResult.deployments[0]?.deploymentId ?? null);
          setSelectedDeploymentDetail(null);
          setDeploymentDetailBusy(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDeploymentHistory([]);
          setSelectedDeploymentId(null);
          setSelectedDeploymentDetail(null);
          setDeploymentDetailBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTask?.taskId, selectedTask?.sandboxId]);

  useEffect(() => {
    let cancelled = false;
    listProjects()
      .then((records) => {
        if (cancelled) {
          return;
        }
        setProjects(records);
        if (records[0]) {
          setSelectedProject(records[0]);
          return listProjectTasks(records[0].projectId).then((nextTasks) => {
            if (!cancelled) {
              setTasks(nextTasks);
              setSelectedTaskId(nextTasks[0]?.taskId ?? null);
            }
          });
        }
      })
      .catch((loadError: Error) => {
        if (!cancelled) {
          setError(loadError.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedTask) {
      setAiPrompt("");
      setAiPlanning(null);
      return;
    }
    setAiPrompt(selectedTask.prompt);
    setAiPlanning(null);
  }, [selectedTask?.taskId]);

  const selectProject = async (project: ProjectRecord) => {
    setSelectedProject(project);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    setError(null);
    const nextTasks = await listProjectTasks(project.projectId);
    setTasks(nextTasks);
    setSelectedTaskId(nextTasks[0]?.taskId ?? null);
    setNewTaskTitle("");
    setNewTaskPrompt("");
  };

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreate) {
      return;
    }
    setBusy(true);
    setError(null);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();

    try {
      const result = await createProjectWithInitialTask({
        name: projectName.trim(),
        type: projectType,
        prompt: prompt.trim()
      });
      setProjects((current) => [result.project, ...current.filter((project) => project.projectId !== result.project.projectId)]);
      setSelectedProject(result.project);
      setTasks([result.task]);
      setSelectedTaskId(result.task.taskId);
      setProjectName("");
      setPrompt("");
      setNewTaskTitle("");
      setNewTaskPrompt("");
    } catch (createError) {
      setError((createError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const createFollowupTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedProject || !canCreateTask) {
      return;
    }
    setTaskCreateBusy(true);
    setError(null);
    try {
      const nextTask = await createProjectTask(selectedProject.projectId, {
        title: newTaskTitle.trim(),
        prompt: newTaskPrompt.trim()
      });
      setTasks((current) => [nextTask, ...current.filter((task) => task.taskId !== nextTask.taskId)]);
      setSelectedTaskId(nextTask.taskId);
      setExecution(null);
      setTaskLogs(null);
      setAiPlanning(null);
      setAiPrompt(nextTask.prompt);
      resetWorkspaceFiles();
      resetPreview();
      resetDeployment();
      setNewTaskTitle("");
      setNewTaskPrompt("");
    } catch (createError) {
      setError((createError as Error).message);
    } finally {
      setTaskCreateBusy(false);
    }
  };

  const selectTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    setError(null);
  };

  const runSelectedTask = async () => {
    if (!selectedTask) {
      return;
    }
    setBusy(true);
    setError(null);
    setTaskLogs(null);
    setAiPlanning(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();

    try {
      const result = await runTaskCommand(selectedTask.taskId, command);
      setExecution(result);
      setTasks((current) => current.map((task) => (task.taskId === result.task.taskId ? result.task : task)));
      if (result.task.sandboxId) {
        setTaskLogs(await readTaskLogs(result.task.taskId));
        await refreshWorkspaceFiles(result.task.taskId);
      }
    } catch (runError) {
      setError((runError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const runSelectedTaskWithAi = async () => {
    if (!selectedTask) {
      return;
    }
    setBusy(true);
    setError(null);
    setTaskLogs(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();

    try {
      const promptInput = aiPrompt.trim();
      const result = await runTaskWithAi(selectedTask.taskId, promptInput.length > 0 ? promptInput : undefined);
      setAiPlanning(result.planning);
      setCommand(result.planning.command);
      setExecution(result);
      setTasks((current) => current.map((task) => (task.taskId === result.task.taskId ? result.task : task)));
      if (result.task.sandboxId) {
        setTaskLogs(await readTaskLogs(result.task.taskId));
        await refreshWorkspaceFiles(result.task.taskId);
      }
    } catch (runError) {
      setError((runError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="grid min-h-screen grid-cols-1 gap-4 p-4 xl:grid-cols-[260px_420px_minmax(640px,1fr)]">
        <Card className="bg-card text-card-foreground">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Folder className="size-4" />
              vibe_work
            </CardTitle>
            <CardDescription className="flex items-center justify-between">
              项目
              <Button variant="outline" size="icon" aria-label="刷新项目" onClick={() => void listProjects().then(setProjects)}>
                <RefreshCw />
              </Button>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {projects.map((project) => (
              <Button
                key={project.projectId}
                type="button"
                variant={selectedProject?.projectId === project.projectId ? "default" : "ghost"}
                className="h-auto justify-start px-3 py-2 text-left"
                onClick={() => void selectProject(project)}
              >
                <span className="truncate">{project.name}</span>
                <span className="truncate text-xs opacity-70">{projectTypes.find((type) => type.value === project.type)?.label ?? project.type}</span>
              </Button>
            ))}
            {projects.length === 0 ? <p className="text-sm text-muted-foreground">暂无项目</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4" />
              新建项目
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={(event) => void createProject(event)}>
              <label className="flex flex-col gap-2 text-sm">
                <span>项目名称</span>
                <Input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
              </label>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm">应用类型</legend>
                <div className="grid grid-cols-2 gap-2">
                  {projectTypes.map((type) => (
                    <Button
                      key={type.value}
                      type="button"
                      size="sm"
                      variant={projectType === type.value ? "default" : "outline"}
                      onClick={() => setProjectType(type.value)}
                    >
                      {type.label}
                    </Button>
                  ))}
                </div>
              </fieldset>
              <label className="flex flex-col gap-2 text-sm">
                <span>自然语言需求</span>
                <Textarea value={prompt} rows={8} onChange={(event) => setPrompt(event.target.value)} />
              </label>
              <Button type="submit" disabled={!canCreate}>
                <Plus data-icon="inline-start" />
                创建项目
              </Button>
            </form>
          </CardContent>
        </Card>

        <section className="flex flex-col gap-4" aria-label="项目工作台">
          <Card>
            <CardHeader className="pb-3">
              <h1 className="font-heading text-xl font-medium leading-snug">{selectedProject?.name ?? "等待项目"}</h1>
              <CardDescription>{selectedProject ? selectedProject.prompt : "选择或创建一个项目。"}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={!selectedTask?.sandboxId || previewBusy} onClick={() => void openTaskPreview()}>
                <Eye data-icon="inline-start" />
                预览
              </Button>
              <Button variant="outline" disabled={!selectedTask?.sandboxId || deployBusy} onClick={() => void deploySelectedTask()}>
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
                <form className="flex flex-col gap-2 rounded-lg border border-border p-3" onSubmit={(event) => void createFollowupTask(event)}>
                  <label className="flex flex-col gap-1 text-sm">
                    <span>任务标题</span>
                    <Input value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span>任务需求</span>
                    <Textarea rows={2} value={newTaskPrompt} onChange={(event) => setNewTaskPrompt(event.target.value)} />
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
                    onClick={() => selectTask(task.taskId)}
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
                  <Textarea value={aiPrompt} rows={3} onChange={(event) => setAiPrompt(event.target.value)} />
                </label>
                <label className="flex flex-col gap-2 text-sm">
                  <span>命令</span>
                  <Input value={command} onChange={(event) => setCommand(event.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={!selectedTask || busy} onClick={() => void runSelectedTask()}>
                    <Play data-icon="inline-start" />
                    运行任务
                  </Button>
                  <Button type="button" variant="outline" disabled={!selectedTask || busy} onClick={() => void runSelectedTaskWithAi()}>
                    <Terminal data-icon="inline-start" />
                    AI 执行
                  </Button>
                </div>
                <Separator />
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

          {error ? <Card><CardContent className="pt-4 text-sm text-destructive">{error}</CardContent></Card> : null}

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
                          void selectTaskDeployment(selectedTask.taskId, record.deploymentId);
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
                        void openWorkspaceFile(selectedTask.taskId, filePath).catch((openError) => {
                          setError((openError as Error).message);
                        });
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
      </div>
    </main>
  );
}

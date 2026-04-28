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
  readTaskConversations,
  readTaskFile,
  readTaskLogs,
  readTaskPreview,
  runTaskCommand,
  runTaskWithAi
} from "./api";
import { ProjectCreatePanel } from "@/components/workbench/project-create-panel";
import { ProjectListPanel } from "@/components/workbench/project-list-panel";
import { ProjectWorkbenchPanel } from "@/components/workbench/project-workbench-panel";
import { formatLogs } from "@/workbench-formatters";
import type {
  AiRunResult,
  ProjectRecord,
  ProjectType,
  RunCommandResult,
  TaskConversationMessage,
  TaskDeploymentRecord,
  TaskDeploymentResult,
  TaskLogsResult,
  TaskPreviewResult,
  TaskRecord,
  WorkspaceFileItem
} from "./types";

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
  const [conversationMessages, setConversationMessages] = useState<TaskConversationMessage[]>([]);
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

  const resetConversations = () => {
    setConversationMessages([]);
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

  const refreshTaskConversations = async (taskId: string) => {
    const conversationResult = await readTaskConversations(taskId);
    setConversationMessages(conversationResult.messages);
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
      setConversationMessages([]);
      return;
    }
    setAiPrompt(selectedTask.prompt);
    setAiPlanning(null);
    void refreshTaskConversations(selectedTask.taskId).catch(() => {
      setConversationMessages([]);
    });
  }, [selectedTask?.taskId]);

  const selectProject = async (project: ProjectRecord) => {
    setSelectedProject(project);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    resetConversations();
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
    resetConversations();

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
      setConversationMessages([]);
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
      resetConversations();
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
    resetConversations();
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
      await refreshTaskConversations(result.task.taskId);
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
    resetConversations();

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
      await refreshTaskConversations(result.task.taskId);
    } catch (runError) {
      setError((runError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const refreshProjects = () => {
    setError(null);
    void listProjects()
      .then(setProjects)
      .catch((loadError: Error) => {
        setError(loadError.message);
      });
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="grid min-h-screen grid-cols-1 gap-4 p-4 xl:grid-cols-[260px_420px_minmax(640px,1fr)]">
        <ProjectListPanel
          projects={projects}
          selectedProjectId={selectedProject?.projectId ?? null}
          onSelectProject={(project) => {
            void selectProject(project).catch((selectError: Error) => {
              setError(selectError.message);
            });
          }}
          onRefreshProjects={refreshProjects}
        />

        <ProjectCreatePanel
          projectName={projectName}
          projectType={projectType}
          prompt={prompt}
          canCreate={canCreate}
          onProjectNameChange={setProjectName}
          onProjectTypeChange={setProjectType}
          onPromptChange={setPrompt}
          onSubmit={(event) => void createProject(event)}
        />

        <ProjectWorkbenchPanel
          selectedProject={selectedProject}
          selectedTask={selectedTask}
          tasks={tasks}
          newTaskTitle={newTaskTitle}
          newTaskPrompt={newTaskPrompt}
          canCreateTask={canCreateTask}
          aiPrompt={aiPrompt}
          command={command}
          aiPlanning={aiPlanning}
          conversationMessages={conversationMessages}
          execution={execution}
          logsText={logsText}
          taskPreview={taskPreview}
          previewBusy={previewBusy}
          latestDeployment={latestDeployment}
          deploymentHistory={deploymentHistory}
          selectedDeploymentId={selectedDeploymentId}
          deploymentDetailBusy={deploymentDetailBusy}
          deployBusy={deployBusy}
          workspaceRootPath={workspaceRootPath}
          workspaceFiles={workspaceFiles}
          selectedFilePath={selectedFilePath}
          selectedFileContent={selectedFileContent}
          fileBusy={fileBusy}
          error={error}
          busy={busy}
          onOpenPreview={() => void openTaskPreview()}
          onDeployTask={() => void deploySelectedTask()}
          onCreateTask={(event) => void createFollowupTask(event)}
          onNewTaskTitleChange={setNewTaskTitle}
          onNewTaskPromptChange={setNewTaskPrompt}
          onSelectTask={selectTask}
          onAiPromptChange={setAiPrompt}
          onCommandChange={setCommand}
          onRunTask={() => void runSelectedTask()}
          onRunTaskWithAi={() => void runSelectedTaskWithAi()}
          onSelectDeployment={(taskId, deploymentId) => {
            void selectTaskDeployment(taskId, deploymentId);
          }}
          onOpenWorkspaceFile={(taskId, filePath) => {
            void openWorkspaceFile(taskId, filePath).catch((openError: Error) => {
              setError(openError.message);
            });
          }}
        />
      </div>
    </main>
  );
}

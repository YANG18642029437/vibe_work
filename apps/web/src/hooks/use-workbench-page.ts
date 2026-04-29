import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  createProjectTask,
  createProjectWithInitialTask,
  deployTask,
  listProjectTasks,
  listProjects,
  listTaskFiles,
  readTaskConversations,
  readTaskDeploymentDetail,
  readTaskDeploymentHistory,
  readTaskFile,
  readTaskLogs,
  readTaskPreview,
  runProjectAiChat,
  subscribeTaskConversations,
  writeTaskFile,
  runTaskWithAiPlan,
  runTaskCommand,
  runTaskWithAi
} from "@/lib/workbench/api";
import { suggestRuntimePanelTabByMessages } from "@/lib/workbench/conversation-events";
import { formatLogs } from "@/lib/workbench/formatters";
import type {
  AiRunResult,
  ProjectRecord,
  ProjectType,
  RuntimePanelTab,
  RunCommandResult,
  TaskConversationMessage,
  TaskDeploymentRecord,
  TaskDeploymentResult,
  TaskLogsResult,
  TaskPreviewResult,
  TaskRecord,
  WorkspaceFileItem
} from "@/types/workbench";

const resolveConversationCursor = (messages: TaskConversationMessage[]): number =>
  messages.reduce((cursor, message) => {
    if (typeof message.id === "number" && message.id > cursor) {
      return message.id;
    }
    return cursor;
  }, 0);

const normalizeConversationMessages = (messages: TaskConversationMessage[]): TaskConversationMessage[] => {
  const deduped = new Map<string, TaskConversationMessage>();
  messages.forEach((message) => {
    const key = typeof message.id === "number" ? `id:${message.id}` : `messageId:${message.messageId}`;
    deduped.set(key, message);
  });
  return [...deduped.values()].sort((left, right) => {
    const leftId = typeof left.id === "number" ? left.id : Number.MAX_SAFE_INTEGER;
    const rightId = typeof right.id === "number" ? right.id : Number.MAX_SAFE_INTEGER;
    if (leftId !== rightId) {
      return leftId - rightId;
    }
    return left.createdAt.localeCompare(right.createdAt);
  });
};

export const useWorkbenchPage = () => {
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
  const [planPendingTaskId, setPlanPendingTaskId] = useState<string | null>(null);
  const [execution, setExecution] = useState<RunCommandResult | null>(null);
  const [taskLogs, setTaskLogs] = useState<TaskLogsResult | null>(null);
  const [conversationMessages, setConversationMessages] = useState<TaskConversationMessage[]>([]);
  const [conversationStreaming, setConversationStreaming] = useState(false);
  const [workspaceRootPath, setWorkspaceRootPath] = useState<string>(".");
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileItem[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [selectedFileContent, setSelectedFileContent] = useState<string>("");
  const [fileBusy, setFileBusy] = useState(false);
  const [fileWriteBusy, setFileWriteBusy] = useState(false);
  const [taskPreview, setTaskPreview] = useState<TaskPreviewResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [taskDeployment, setTaskDeployment] = useState<TaskDeploymentResult | null>(null);
  const [deploymentHistory, setDeploymentHistory] = useState<TaskDeploymentRecord[]>([]);
  const [selectedDeploymentId, setSelectedDeploymentId] = useState<string | null>(null);
  const [selectedDeploymentDetail, setSelectedDeploymentDetail] = useState<TaskDeploymentRecord | null>(null);
  const [deploymentDetailBusy, setDeploymentDetailBusy] = useState(false);
  const [deployBusy, setDeployBusy] = useState(false);
  const [runtimePanelTab, setRuntimePanelTab] = useState<RuntimePanelTab>("preview");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const conversationCursorRef = useRef(0);
  const conversationMessagesRef = useRef<TaskConversationMessage[]>([]);

  const selectedTask = selectedTaskId ? tasks.find((task) => task.taskId === selectedTaskId) ?? tasks[0] ?? null : tasks[0] ?? null;
  const planPending = Boolean(selectedTask?.taskId && planPendingTaskId === selectedTask.taskId);
  const canCreate = projectName.trim().length > 0 && prompt.trim().length > 0 && !busy;
  const canCreateTask = Boolean(selectedProject) && newTaskTitle.trim().length > 0 && newTaskPrompt.trim().length > 0 && !taskCreateBusy && !busy;
  const logsText = useMemo(() => formatLogs(taskLogs?.logs), [taskLogs]);

  const latestDeployment = useMemo(() => {
    const historySelectedDeployment =
      selectedDeploymentId === null ? null : deploymentHistory.find((record) => record.deploymentId === selectedDeploymentId) ?? null;
    return selectedDeploymentDetail ?? taskDeployment?.deployment ?? historySelectedDeployment ?? deploymentHistory[0] ?? null;
  }, [selectedDeploymentDetail, taskDeployment, selectedDeploymentId, deploymentHistory]);

  const resetWorkspaceFiles = () => {
    setWorkspaceRootPath(".");
    setWorkspaceFiles([]);
    setSelectedFilePath(null);
    setSelectedFileContent("");
    setFileBusy(false);
    setFileWriteBusy(false);
  };

  const resetPreview = () => {
    setTaskPreview(null);
    setPreviewBusy(false);
  };

  const resetConversations = () => {
    setConversationMessages([]);
    conversationCursorRef.current = 0;
    conversationMessagesRef.current = [];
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
    setError(null);
    try {
      const fileResult = await readTaskFile(taskId, filePath);
      setSelectedFileContent(fileResult.file.content);
      await refreshTaskConversations(taskId).catch(() => undefined);
    } catch (openError) {
      setError((openError as Error).message);
    } finally {
      setFileBusy(false);
    }
  };

  const refreshWorkspaceFiles = async (taskId: string, preferredFilePath?: string) => {
    setFileBusy(true);
    try {
      const filesResult = await listTaskFiles(taskId);
      setWorkspaceRootPath(filesResult.files.path);
      setWorkspaceFiles(filesResult.files.items);
      const preferredRegularFile =
        preferredFilePath && filesResult.files.items.some((item) => !item.isDir && item.name === preferredFilePath) ? preferredFilePath : null;
      const firstRegularFile = filesResult.files.items.find((item) => !item.isDir);
      const targetFilePath = preferredRegularFile ?? firstRegularFile?.name ?? null;
      if (!targetFilePath) {
        setSelectedFilePath(null);
        setSelectedFileContent("");
        return;
      }
      await openWorkspaceFile(taskId, targetFilePath);
    } finally {
      setFileBusy(false);
    }
  };

  const saveWorkspaceFile = async () => {
    if (!selectedTask || !selectedFilePath) {
      return;
    }
    setFileWriteBusy(true);
    setError(null);
    try {
      await writeTaskFile(selectedTask.taskId, selectedFilePath, selectedFileContent);
      await refreshWorkspaceFiles(selectedTask.taskId, selectedFilePath);
      await refreshTaskConversations(selectedTask.taskId);
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setFileWriteBusy(false);
    }
  };

  const createWorkspaceFile = async (path: string) => {
    if (!selectedTask) {
      return;
    }
    const normalizedPath = path.trim();
    if (normalizedPath.length === 0) {
      setError("文件路径不能为空");
      return;
    }
    setFileWriteBusy(true);
    setError(null);
    try {
      await writeTaskFile(selectedTask.taskId, normalizedPath, "");
      await refreshWorkspaceFiles(selectedTask.taskId, normalizedPath);
      await refreshTaskConversations(selectedTask.taskId);
    } catch (createError) {
      setError((createError as Error).message);
    } finally {
      setFileWriteBusy(false);
    }
  };

  const refreshTaskConversations = async (taskId: string) => {
    const conversationResult = await readTaskConversations(taskId);
    const normalizedMessages = normalizeConversationMessages(conversationResult.messages);
    setConversationMessages(normalizedMessages);
    const nextCursor = resolveConversationCursor(normalizedMessages);
    conversationCursorRef.current = nextCursor;
    const suggestedTab = suggestRuntimePanelTabByMessages(normalizedMessages);
    if (suggestedTab) {
      setRuntimePanelTab(suggestedTab);
    }
  };

  const openTaskPreview = async () => {
    if (!selectedTask?.sandboxId) {
      return;
    }
    setRuntimePanelTab("preview");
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
    setRuntimePanelTab("deploy");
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
      setPlanPendingTaskId(null);
      resetConversations();
      setRuntimePanelTab("preview");
      return;
    }
    setAiPrompt("");
    setAiPlanning(null);
    conversationCursorRef.current = 0;
    void refreshTaskConversations(selectedTask.taskId).catch(() => {
      resetConversations();
    });
  }, [selectedTask?.taskId]);

  useEffect(() => {
    if (!selectedTask?.taskId) {
      setConversationStreaming(false);
      return;
    }
    let disposed = false;
    setConversationStreaming(false);
    let streamSubscription: { close: () => void } | null = null;
    try {
      streamSubscription = subscribeTaskConversations(selectedTask.taskId, {
        afterId: conversationCursorRef.current,
        onConversation: (payload) => {
          if (disposed) {
            return;
          }
          const mergedMessages = normalizeConversationMessages([...conversationMessagesRef.current, ...payload.messages]);
          const nextCursor = Math.max(payload.cursor ?? 0, resolveConversationCursor(mergedMessages));
          setConversationMessages(mergedMessages);
          conversationCursorRef.current = nextCursor;
          conversationMessagesRef.current = mergedMessages;
          const suggestedTab = suggestRuntimePanelTabByMessages(mergedMessages);
          if (suggestedTab) {
            setRuntimePanelTab(suggestedTab);
          }
          setConversationStreaming(true);
        },
        onError: () => {
          if (disposed) {
            return;
          }
          setConversationStreaming(false);
        }
      });
      setConversationStreaming(true);
    } catch (_error) {
      setConversationStreaming(false);
    }

    return () => {
      disposed = true;
      setConversationStreaming(false);
      streamSubscription?.close();
    };
  }, [selectedTask?.taskId]);

  useEffect(() => {
    conversationMessagesRef.current = conversationMessages;
  }, [conversationMessages]);

  useEffect(() => {
    if (!busy || !selectedTask?.taskId || conversationStreaming) {
      return;
    }
    let cancelled = false;
    let refreshing = false;
    const timer = window.setInterval(() => {
      if (cancelled || refreshing) {
        return;
      }
      refreshing = true;
      refreshTaskConversations(selectedTask.taskId)
        .catch(() => undefined)
        .finally(() => {
          refreshing = false;
        });
    }, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [busy, selectedTask?.taskId, conversationStreaming]);

  const selectProject = async (project: ProjectRecord) => {
    setSelectedProject(project);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    setPlanPendingTaskId(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    resetConversations();
    setError(null);
    try {
      const nextTasks = await listProjectTasks(project.projectId);
      setTasks(nextTasks);
      setSelectedTaskId(nextTasks[0]?.taskId ?? null);
      setRuntimePanelTab("preview");
      setNewTaskTitle("");
      setNewTaskPrompt("");
    } catch (selectError) {
      setError((selectError as Error).message);
    }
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
    setPlanPendingTaskId(null);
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
      setProjects((current) => [result.project, ...current.filter((projectItem) => projectItem.projectId !== result.project.projectId)]);
      setSelectedProject(result.project);
      setTasks([result.task]);
      setSelectedTaskId(result.task.taskId);
      setRuntimePanelTab("preview");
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
      setRuntimePanelTab("preview");
      setExecution(null);
      setTaskLogs(null);
      setAiPlanning(null);
      setPlanPendingTaskId(null);
      resetConversations();
      setAiPrompt("");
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
    setRuntimePanelTab("preview");
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    setPlanPendingTaskId(null);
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
      setRuntimePanelTab("output");
      setPlanPendingTaskId(null);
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
    setPlanPendingTaskId(null);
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
      setRuntimePanelTab("output");
      setPlanPendingTaskId(null);
      await refreshTaskConversations(result.task.taskId);
    } catch (runError) {
      setError((runError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const planSelectedTaskWithAi = async () => {
    if (!selectedTask) {
      return;
    }
    setBusy(true);
    setError(null);
    setExecution(null);
    setTaskLogs(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();

    try {
      const promptInput = aiPrompt.trim();
      const result = await runTaskWithAiPlan(selectedTask.taskId, promptInput.length > 0 ? promptInput : undefined);
      setAiPlanning(result.planning);
      setCommand(result.planning.command);
      setPlanPendingTaskId(result.task.taskId);
      setTasks((current) => current.map((task) => (task.taskId === result.task.taskId ? result.task : task)));
      await refreshTaskConversations(result.task.taskId);
    } catch (runError) {
      setError((runError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sendProjectMessageWithAi = async () => {
    if (!selectedProject) {
      return;
    }
    const promptInput = aiPrompt.trim();
    if (promptInput.length === 0) {
      setError("prompt is required");
      return;
    }

    setBusy(true);
    setError(null);
    setExecution(null);
    setTaskLogs(null);
    setAiPlanning(null);
    setPlanPendingTaskId(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    resetConversations();

    try {
      const result = await runProjectAiChat(selectedProject.projectId, {
        prompt: promptInput,
        mode: "run"
      });
      setSelectedProject(result.project);
      setProjects((current) => [result.project, ...current.filter((projectItem) => projectItem.projectId !== result.project.projectId)]);
      setTasks(result.tasks);
      setSelectedTaskId(result.task.taskId);
      setAiPlanning(result.planning);
      setCommand(result.planning.command);
      setExecution(result.execution && result.sandbox ? { task: result.task, sandbox: result.sandbox, execution: result.execution } : null);
      if (result.task.sandboxId) {
        setTaskLogs(await readTaskLogs(result.task.taskId));
        await refreshWorkspaceFiles(result.task.taskId);
      }
      setRuntimePanelTab("output");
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

  const confirmPlannedTaskExecution = async () => {
    if (!selectedTask || !planPending) {
      return;
    }
    await runSelectedTask();
  };

  const sendConversationMessage = async () => {
    if (!selectedProject || aiPrompt.trim().length === 0) {
      return;
    }
    await sendProjectMessageWithAi();
  };

  return {
    projects,
    selectedProject,
    tasks,
    selectedTask,
    projectName,
    projectType,
    prompt,
    newTaskTitle,
    newTaskPrompt,
    taskCreateBusy,
    command,
    aiPrompt,
    aiPlanning,
    planPending,
    execution,
    conversationMessages,
    logsText,
    taskPreview,
    previewBusy,
    latestDeployment,
    deploymentHistory,
    selectedDeploymentId,
    deploymentDetailBusy,
    deployBusy,
    runtimePanelTab,
    workspaceRootPath,
    workspaceFiles,
    selectedFilePath,
    selectedFileContent,
    fileBusy,
    fileWriteBusy,
    error,
    busy,
    canCreate,
    canCreateTask,
    setProjectName,
    setProjectType,
    setPrompt,
    setNewTaskTitle,
    setNewTaskPrompt,
    setAiPrompt,
    setCommand,
    setSelectedFileContent,
    setRuntimePanelTab,
    selectProject,
    createProject,
    createFollowupTask,
    selectTask,
    runSelectedTask,
    confirmPlannedTaskExecution,
    planSelectedTaskWithAi,
    runSelectedTaskWithAi,
    sendProjectMessageWithAi,
    sendConversationMessage,
    openTaskPreview,
    deploySelectedTask,
    selectTaskDeployment,
    openWorkspaceFile,
    createWorkspaceFile,
    saveWorkspaceFile,
    refreshProjects
  };
};

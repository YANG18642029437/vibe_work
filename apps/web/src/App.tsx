import { Eye, FileText, Folder, Play, Plus, RefreshCw, Rocket, ScrollText, Terminal } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createProjectWithInitialTask,
  deployTask,
  listProjectTasks,
  listProjects,
  listTaskFiles,
  readTaskDeploymentHistory,
  readTaskFile,
  readTaskLogs,
  readTaskPreview,
  runTaskCommand
} from "./api";
import type {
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
import "./styles.css";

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

export default function App() {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(null);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState<ProjectType>("web_app");
  const [prompt, setPrompt] = useState("");
  const [command, setCommand] = useState("printf hello-from-vibe-work");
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
  const [deployBusy, setDeployBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedTask = tasks[0] ?? null;
  const canCreate = projectName.trim().length > 0 && prompt.trim().length > 0 && !busy;
  const logsText = useMemo(() => formatLogs(taskLogs?.logs), [taskLogs]);
  const latestDeployment = taskDeployment?.deployment ?? deploymentHistory[0] ?? null;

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
    } catch (deployError) {
      setError((deployError as Error).message);
    } finally {
      setDeployBusy(false);
    }
  };

  useEffect(() => {
    if (!selectedTask?.sandboxId) {
      setTaskDeployment(null);
      setDeploymentHistory([]);
      return;
    }
    let cancelled = false;
    readTaskDeploymentHistory(selectedTask.taskId)
      .then((historyResult) => {
        if (!cancelled) {
          setDeploymentHistory(historyResult.deployments);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDeploymentHistory([]);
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

  const selectProject = async (project: ProjectRecord) => {
    setSelectedProject(project);
    setExecution(null);
    setTaskLogs(null);
    resetWorkspaceFiles();
    resetPreview();
    resetDeployment();
    setError(null);
    setTasks(await listProjectTasks(project.projectId));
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
      setProjectName("");
      setPrompt("");
    } catch (createError) {
      setError((createError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const runSelectedTask = async () => {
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

  return (
    <main className="workbench-shell">
      <aside className="project-rail" aria-label="项目列表">
        <div className="brand">
          <Folder aria-hidden="true" size={22} />
          <span>vibe_work</span>
        </div>
        <div className="rail-header">
          <span>项目</span>
          <button className="icon-button" type="button" aria-label="刷新项目" onClick={() => listProjects().then(setProjects)}>
            <RefreshCw aria-hidden="true" size={16} />
          </button>
        </div>
        <div className="project-list">
          {projects.map((project) => (
            <button
              className={`project-item ${selectedProject?.projectId === project.projectId ? "is-active" : ""}`}
              type="button"
              key={project.projectId}
              onClick={() => void selectProject(project)}
            >
              <span>{project.name}</span>
              <small>{projectTypes.find((type) => type.value === project.type)?.label ?? project.type}</small>
            </button>
          ))}
          {projects.length === 0 ? <p className="empty-state">暂无项目</p> : null}
        </div>
      </aside>

      <section className="compose-panel" aria-label="项目创建">
        <div className="section-title">
          <Plus aria-hidden="true" size={18} />
          <h1>新建项目</h1>
        </div>
        <form className="project-form" onSubmit={(event) => void createProject(event)}>
          <label>
            <span>项目名称</span>
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
          </label>
          <fieldset>
            <legend>应用类型</legend>
            <div className="type-segments">
              {projectTypes.map((type) => (
                <button
                  className={projectType === type.value ? "is-selected" : ""}
                  type="button"
                  key={type.value}
                  onClick={() => setProjectType(type.value)}
                >
                  {type.label}
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            <span>自然语言需求</span>
            <textarea value={prompt} rows={8} onChange={(event) => setPrompt(event.target.value)} />
          </label>
          <button className="primary-button" type="submit" disabled={!canCreate}>
            <Plus aria-hidden="true" size={16} />
            创建项目
          </button>
        </form>
      </section>

      <section className="workspace-panel" aria-label="项目工作台">
        <div className="workspace-heading">
          <div>
            <p className="eyebrow">Workspace</p>
            <h2>{selectedProject?.name ?? "等待项目"}</h2>
          </div>
          <div className="action-row">
            <button
              className="secondary-button"
              type="button"
              disabled={!selectedTask?.sandboxId || previewBusy}
              onClick={() => void openTaskPreview()}
            >
              <Eye aria-hidden="true" size={16} />
              预览
            </button>
            <button
              className="secondary-button"
              type="button"
              disabled={!selectedTask?.sandboxId || deployBusy}
              onClick={() => void deploySelectedTask()}
            >
              <Rocket aria-hidden="true" size={16} />
              部署
            </button>
          </div>
        </div>

        {selectedProject ? <p className="project-prompt">{selectedProject.prompt}</p> : <p className="project-prompt">选择或创建一个项目。</p>}

        <div className="workspace-grid">
          <section className="tool-panel" aria-label="任务">
            <div className="tool-title">
              <ScrollText aria-hidden="true" size={17} />
              <h3>任务</h3>
            </div>
            {tasks.map((task) => (
              <article className="task-row" key={task.taskId}>
                <div>
                  <strong>{task.title}</strong>
                  <p>{task.prompt}</p>
                </div>
                <div className="badge-row">
                  <span className={`status-badge status-${task.status}`}>{statusLabels[task.status]}</span>
                  <span className={`status-badge verify-${task.verificationStatus}`}>{verificationLabels[task.verificationStatus]}</span>
                </div>
              </article>
            ))}
            {tasks.length === 0 ? <p className="empty-state">暂无任务</p> : null}
          </section>

          <section className="tool-panel" aria-label="命令">
            <div className="tool-title">
              <Terminal aria-hidden="true" size={17} />
              <h3>执行</h3>
            </div>
            <label>
              <span>命令</span>
              <input value={command} onChange={(event) => setCommand(event.target.value)} />
            </label>
            <button className="primary-button" type="button" disabled={!selectedTask || busy} onClick={() => void runSelectedTask()}>
              <Play aria-hidden="true" size={16} />
              运行任务
            </button>
          </section>
        </div>

        {error ? <div className="error-banner">{error}</div> : null}

        <section className="terminal-panel" aria-label="执行输出">
          <div className="terminal-title">stdout</div>
          <pre>{execution?.execution.stdout || " "}</pre>
          {execution?.execution.stderr ? (
            <>
              <div className="terminal-title">stderr</div>
              <pre>{execution.execution.stderr}</pre>
            </>
          ) : null}
        </section>

        <section className="terminal-panel" aria-label="日志">
          <div className="terminal-title">logs</div>
          <pre>{logsText || " "}</pre>
        </section>

        <section className="preview-panel" aria-label="预览">
          <div className="tool-title">
            <Eye aria-hidden="true" size={17} />
            <h3>预览</h3>
          </div>
          {taskPreview?.preview.status === "ready" ? (
            <iframe className="preview-frame" title="任务预览" srcDoc={taskPreview.preview.html} sandbox="" />
          ) : (
            <p className="empty-state">
              {previewBusy ? "加载预览中..." : taskPreview?.preview.status === "missing" ? "暂无 index.html 预览" : "暂无预览"}
            </p>
          )}
        </section>

        <section className="deploy-panel" aria-label="部署">
          <div className="tool-title">
            <Rocket aria-hidden="true" size={17} />
            <h3>部署</h3>
          </div>
          {latestDeployment ? (
            <div className="deploy-grid">
              <p className="files-meta">{latestDeployment.deploymentId}</p>
              <div className="badge-row">
                <span className={`status-badge status-${latestDeployment.status === "ready" ? "succeeded" : "failed"}`}>
                  {latestDeployment.status === "ready" ? "已部署" : "部署失败"}
                </span>
                <span className="status-badge verify-not_run">{latestDeployment.target}</span>
              </div>
              <p>{latestDeployment.message}</p>
              <pre className="deploy-logs">{latestDeployment.logs.join("\n")}</pre>
              <div className="deploy-audit">
                <div className="terminal-title">交付快照</div>
                <div className="deploy-audit-grid">
                  <p>task: {statusLabels[latestDeployment.taskSnapshot.taskStatus]}</p>
                  <p>verify: {verificationLabels[latestDeployment.taskSnapshot.verificationStatus]}</p>
                  <p>commit: {formatNullableText(latestDeployment.taskSnapshot.commitHash)}</p>
                  <p>plan: {formatNullableText(latestDeployment.taskSnapshot.planPath)}</p>
                  <p>summary: {formatNullableText(latestDeployment.taskSnapshot.summaryPath)}</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="empty-state">{deployBusy ? "部署中..." : "暂无部署记录"}</p>
          )}
          {deploymentHistory.length > 0 ? (
            <div className="deploy-history">
              <div className="terminal-title">部署历史（{deploymentHistory.length}）</div>
              <div className="deploy-history-list">
                {deploymentHistory.map((record) => (
                  <article key={record.deploymentId} className="deploy-history-item">
                    <div className="badge-row">
                      <strong>{record.deploymentId}</strong>
                      <span className={`status-badge status-${record.status === "ready" ? "succeeded" : "failed"}`}>
                        {record.status === "ready" ? "ready" : "failed"}
                      </span>
                    </div>
                    <p>{record.createdAt}</p>
                    <p>{record.target}</p>
                    <p>commit: {formatNullableText(record.taskSnapshot.commitHash)}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <section className="files-panel" aria-label="工作区文件">
          <div className="tool-title">
            <FileText aria-hidden="true" size={17} />
            <h3>文件</h3>
          </div>
          <p className="files-meta">{workspaceRootPath}</p>
          <div className="files-grid">
            <div className="file-list">
              {workspaceFiles.map((item) => {
                const filePath = item.name;
                const isSelected = selectedFilePath === filePath;
                return (
                  <button
                    className={`file-item ${isSelected ? "is-selected" : ""}`}
                    type="button"
                    key={`${item.name}-${item.modTime}`}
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
                    <span>{item.isDir ? `${item.name}/` : item.name}</span>
                    <small>{item.isDir ? "目录" : `${item.size} B`}</small>
                  </button>
                );
              })}
              {workspaceFiles.length === 0 ? (
                <p className="empty-state">{fileBusy ? "加载文件中..." : "暂无文件"}</p>
              ) : null}
            </div>
            <section className="file-content-pane" aria-label="文件内容">
              <div className="terminal-title">{selectedFilePath ?? "content"}</div>
              <pre>{selectedFileContent || " "}</pre>
            </section>
          </div>
        </section>
      </section>
    </main>
  );
}

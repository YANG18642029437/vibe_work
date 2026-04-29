import { ProjectConversationPanel } from "@/components/workbench/project-conversation-panel";
import { ProjectFileExplorer } from "@/components/workbench/project-file-explorer";
import { ProjectRuntimePanel } from "@/components/workbench/project-runtime-panel";
import type {
  AiRunResult,
  ProjectRecord,
  RuntimePanelTab,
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
  runtimePanelTab: RuntimePanelTab;
  workspaceRootPath: string;
  workspaceFiles: WorkspaceFileItem[];
  selectedFilePath: string | null;
  selectedFileContent: string;
  fileBusy: boolean;
  fileWriteBusy: boolean;
  error: string | null;
  busy: boolean;
  onOpenPreview: () => void;
  onDeployTask: () => void;
  onRuntimePanelTabChange: (value: RuntimePanelTab) => void;
  onAiPromptChange: (value: string) => void;
  onCommandChange: (value: string) => void;
  onSendMessage: () => void;
  onRunTask: () => void;
  onConfirmPlannedTaskExecution: () => void;
  onPlanTaskWithAi: () => void;
  onSelectDeployment: (taskId: string, deploymentId: string) => void;
  onOpenWorkspaceFile: (taskId: string, filePath: string) => void;
  onFileContentChange: (value: string) => void;
  onSaveWorkspaceFile: () => void;
  onCreateWorkspaceFile: (path: string) => void;
}

export const ProjectWorkbenchPanel = ({
  selectedProject,
  selectedTask,
  aiPrompt,
  command,
  aiPlanning,
  planPending,
  conversationMessages,
  execution,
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
  onOpenPreview,
  onDeployTask,
  onRuntimePanelTabChange,
  onAiPromptChange,
  onCommandChange,
  onSendMessage,
  onRunTask,
  onConfirmPlannedTaskExecution,
  onPlanTaskWithAi,
  onSelectDeployment,
  onOpenWorkspaceFile,
  onFileContentChange,
  onSaveWorkspaceFile,
  onCreateWorkspaceFile
}: ProjectWorkbenchPanelProps) => (
  <section className="grid min-h-0 gap-4 xl:grid-cols-[420px_320px_minmax(0,1fr)]" aria-label="项目工作台">
    <ProjectConversationPanel
      selectedProject={selectedProject}
      selectedTask={selectedTask}
      aiPrompt={aiPrompt}
      command={command}
      aiPlanning={aiPlanning}
      planPending={planPending}
      conversationMessages={conversationMessages}
      busy={busy}
      onAiPromptChange={onAiPromptChange}
      onCommandChange={onCommandChange}
      onSendMessage={onSendMessage}
      onRunTask={onRunTask}
      onConfirmPlannedTaskExecution={onConfirmPlannedTaskExecution}
      onPlanTaskWithAi={onPlanTaskWithAi}
    />

    <ProjectFileExplorer
      selectedTask={selectedTask}
      workspaceRootPath={workspaceRootPath}
      workspaceFiles={workspaceFiles}
      selectedFilePath={selectedFilePath}
      selectedFileContent={selectedFileContent}
      fileBusy={fileBusy}
      fileWriteBusy={fileWriteBusy}
      onOpenWorkspaceFile={onOpenWorkspaceFile}
      onFileContentChange={onFileContentChange}
      onSaveWorkspaceFile={onSaveWorkspaceFile}
      onCreateWorkspaceFile={onCreateWorkspaceFile}
    />

    <ProjectRuntimePanel
      selectedTask={selectedTask}
      execution={execution}
      logsText={logsText}
      taskPreview={taskPreview}
      previewBusy={previewBusy}
      latestDeployment={latestDeployment}
      deploymentHistory={deploymentHistory}
      selectedDeploymentId={selectedDeploymentId}
      deploymentDetailBusy={deploymentDetailBusy}
      deployBusy={deployBusy}
      activeTab={runtimePanelTab}
      onActiveTabChange={onRuntimePanelTabChange}
      onOpenPreview={onOpenPreview}
      onDeployTask={onDeployTask}
      onSelectDeployment={onSelectDeployment}
    />

    {error ? <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive xl:col-span-3">{error}</p> : null}
  </section>
);

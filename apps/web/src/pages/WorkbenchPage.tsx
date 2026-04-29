import { ProjectCreatePanel } from "@/components/workbench/project-create-panel";
import { ProjectListPanel } from "@/components/workbench/project-list-panel";
import { ProjectTaskRail } from "@/components/workbench/project-task-rail";
import { ProjectWorkbenchPanel } from "@/components/workbench/project-workbench-panel";
import { useWorkbenchPage } from "@/hooks/use-workbench-page";

export const WorkbenchPage = () => {
  const workbench = useWorkbenchPage();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="grid min-h-screen grid-cols-1 gap-4 p-4 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="flex min-h-0 flex-col gap-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto" aria-label="项目侧边栏">
          <ProjectListPanel
            projects={workbench.projects}
            selectedProjectId={workbench.selectedProject?.projectId ?? null}
            onSelectProject={(project) => {
              void workbench.selectProject(project);
            }}
            onRefreshProjects={workbench.refreshProjects}
          />

          <ProjectCreatePanel
            projectName={workbench.projectName}
            projectType={workbench.projectType}
            prompt={workbench.prompt}
            canCreate={workbench.canCreate}
            onProjectNameChange={workbench.setProjectName}
            onProjectTypeChange={workbench.setProjectType}
            onPromptChange={workbench.setPrompt}
            onSubmit={(event) => {
              void workbench.createProject(event);
            }}
          />

          <ProjectTaskRail
            selectedTask={workbench.selectedTask}
            tasks={workbench.tasks}
            newTaskTitle={workbench.newTaskTitle}
            newTaskPrompt={workbench.newTaskPrompt}
            canCreateTask={workbench.canCreateTask}
            onCreateTask={(event) => {
              void workbench.createFollowupTask(event);
            }}
            onNewTaskTitleChange={workbench.setNewTaskTitle}
            onNewTaskPromptChange={workbench.setNewTaskPrompt}
            onSelectTask={workbench.selectTask}
          />
        </aside>

        <ProjectWorkbenchPanel
          selectedProject={workbench.selectedProject}
          selectedTask={workbench.selectedTask}
          aiPrompt={workbench.aiPrompt}
          command={workbench.command}
          aiPlanning={workbench.aiPlanning}
          planPending={workbench.planPending}
          conversationMessages={workbench.conversationMessages}
          execution={workbench.execution}
          logsText={workbench.logsText}
          taskPreview={workbench.taskPreview}
          previewBusy={workbench.previewBusy}
          latestDeployment={workbench.latestDeployment}
          deploymentHistory={workbench.deploymentHistory}
          selectedDeploymentId={workbench.selectedDeploymentId}
          deploymentDetailBusy={workbench.deploymentDetailBusy}
          deployBusy={workbench.deployBusy}
          runtimePanelTab={workbench.runtimePanelTab}
          workspaceRootPath={workbench.workspaceRootPath}
          workspaceFiles={workbench.workspaceFiles}
          selectedFilePath={workbench.selectedFilePath}
          selectedFileContent={workbench.selectedFileContent}
          fileBusy={workbench.fileBusy}
          fileWriteBusy={workbench.fileWriteBusy}
          error={workbench.error}
          busy={workbench.busy}
          onOpenPreview={() => {
            void workbench.openTaskPreview();
          }}
          onDeployTask={() => {
            void workbench.deploySelectedTask();
          }}
          onRuntimePanelTabChange={workbench.setRuntimePanelTab}
          onAiPromptChange={workbench.setAiPrompt}
          onCommandChange={workbench.setCommand}
          onSendMessage={() => {
            void workbench.sendConversationMessage();
          }}
          onRunTask={() => {
            void workbench.runSelectedTask();
          }}
          onConfirmPlannedTaskExecution={() => {
            void workbench.confirmPlannedTaskExecution();
          }}
          onPlanTaskWithAi={() => {
            void workbench.planSelectedTaskWithAi();
          }}
          onSelectDeployment={(taskId, deploymentId) => {
            void workbench.selectTaskDeployment(taskId, deploymentId);
          }}
          onOpenWorkspaceFile={(taskId, filePath) => {
            void workbench.openWorkspaceFile(taskId, filePath);
          }}
          onFileContentChange={workbench.setSelectedFileContent}
          onSaveWorkspaceFile={() => {
            void workbench.saveWorkspaceFile();
          }}
          onCreateWorkspaceFile={(path) => {
            void workbench.createWorkspaceFile(path);
          }}
        />
      </div>
    </main>
  );
};

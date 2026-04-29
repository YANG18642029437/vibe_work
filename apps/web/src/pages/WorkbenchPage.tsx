import { ProjectCreatePanel } from "@/components/workbench/project-create-panel";
import { ProjectListPanel } from "@/components/workbench/project-list-panel";
import { ProjectWorkbenchPanel } from "@/components/workbench/project-workbench-panel";
import { useWorkbenchPage } from "@/hooks/use-workbench-page";

export const WorkbenchPage = () => {
  const workbench = useWorkbenchPage();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="grid min-h-screen grid-cols-1 gap-4 p-4 xl:grid-cols-[260px_420px_minmax(640px,1fr)]">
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

        <ProjectWorkbenchPanel
          selectedProject={workbench.selectedProject}
          selectedTask={workbench.selectedTask}
          tasks={workbench.tasks}
          newTaskTitle={workbench.newTaskTitle}
          newTaskPrompt={workbench.newTaskPrompt}
          canCreateTask={workbench.canCreateTask}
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
          workspaceRootPath={workbench.workspaceRootPath}
          workspaceFiles={workbench.workspaceFiles}
          selectedFilePath={workbench.selectedFilePath}
          selectedFileContent={workbench.selectedFileContent}
          fileBusy={workbench.fileBusy}
          error={workbench.error}
          busy={workbench.busy}
          onOpenPreview={() => {
            void workbench.openTaskPreview();
          }}
          onDeployTask={() => {
            void workbench.deploySelectedTask();
          }}
          onCreateTask={(event) => {
            void workbench.createFollowupTask(event);
          }}
          onNewTaskTitleChange={workbench.setNewTaskTitle}
          onNewTaskPromptChange={workbench.setNewTaskPrompt}
          onSelectTask={workbench.selectTask}
          onAiPromptChange={workbench.setAiPrompt}
          onCommandChange={workbench.setCommand}
          onRunTask={() => {
            void workbench.runSelectedTask();
          }}
          onConfirmPlannedTaskExecution={() => {
            void workbench.confirmPlannedTaskExecution();
          }}
          onPlanTaskWithAi={() => {
            void workbench.planSelectedTaskWithAi();
          }}
          onRunTaskWithAi={() => {
            void workbench.runSelectedTaskWithAi();
          }}
          onSelectDeployment={(taskId, deploymentId) => {
            void workbench.selectTaskDeployment(taskId, deploymentId);
          }}
          onOpenWorkspaceFile={(taskId, filePath) => {
            void workbench.openWorkspaceFile(taskId, filePath);
          }}
        />
      </div>
    </main>
  );
};

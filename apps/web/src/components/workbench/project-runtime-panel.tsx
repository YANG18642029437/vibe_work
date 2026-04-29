import { Eye, Rocket, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { statusLabels, verificationLabels } from "@/lib/workbench/constants";
import { formatNullableText } from "@/lib/workbench/formatters";
import type { RunCommandResult, RuntimePanelTab, TaskDeploymentRecord, TaskPreviewResult, TaskRecord } from "@/types/workbench";

interface ProjectRuntimePanelProps {
  selectedTask: TaskRecord | null;
  execution: RunCommandResult | null;
  logsText: string;
  taskPreview: TaskPreviewResult | null;
  previewBusy: boolean;
  latestDeployment: TaskDeploymentRecord | null;
  deploymentHistory: TaskDeploymentRecord[];
  selectedDeploymentId: string | null;
  deploymentDetailBusy: boolean;
  deployBusy: boolean;
  activeTab: RuntimePanelTab;
  onActiveTabChange: (value: RuntimePanelTab) => void;
  onOpenPreview: () => void;
  onDeployTask: () => void;
  onSelectDeployment: (taskId: string, deploymentId: string) => void;
}

export const ProjectRuntimePanel = ({
  selectedTask,
  execution,
  logsText,
  taskPreview,
  previewBusy,
  latestDeployment,
  deploymentHistory,
  selectedDeploymentId,
  deploymentDetailBusy,
  deployBusy,
  activeTab,
  onActiveTabChange,
  onOpenPreview,
  onDeployTask,
  onSelectDeployment
}: ProjectRuntimePanelProps) => (
  <ProjectRuntimePanelContent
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
    activeTab={activeTab}
    onActiveTabChange={onActiveTabChange}
    onOpenPreview={onOpenPreview}
    onDeployTask={onDeployTask}
    onSelectDeployment={onSelectDeployment}
  />
);

const ProjectRuntimePanelContent = ({
  selectedTask,
  execution,
  logsText,
  taskPreview,
  previewBusy,
  latestDeployment,
  deploymentHistory,
  selectedDeploymentId,
  deploymentDetailBusy,
  deployBusy,
  activeTab,
  onActiveTabChange,
  onOpenPreview,
  onDeployTask,
  onSelectDeployment
}: ProjectRuntimePanelProps) => {
  const openPreview = () => {
    onActiveTabChange("preview");
    onOpenPreview();
  };

  const deployTask = () => {
    onActiveTabChange("deploy");
    onDeployTask();
  };

  return (
    <section className="flex min-h-[720px] flex-col" aria-label="运行面板">
      <Card className="min-h-0 flex-1">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Terminal />
                运行面板
              </CardTitle>
              <CardDescription>预览、部署、输出与日志会跟随当前 task 更新。</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={!selectedTask?.sandboxId || previewBusy} onClick={openPreview}>
                <Eye data-icon="inline-start" />
                预览
              </Button>
              <Button variant="outline" disabled={!selectedTask?.sandboxId || deployBusy} onClick={deployTask}>
                <Rocket data-icon="inline-start" />
                部署
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="min-h-0 pt-0">
          <Tabs value={activeTab} onValueChange={(value) => onActiveTabChange(value as RuntimePanelTab)} className="min-h-0">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="preview">预览</TabsTrigger>
            <TabsTrigger value="deploy">部署</TabsTrigger>
            <TabsTrigger value="output">输出</TabsTrigger>
            <TabsTrigger value="logs">日志</TabsTrigger>
          </TabsList>

          <TabsContent value="preview" forceMount className="data-[state=inactive]:hidden">
            {taskPreview?.preview.status === "ready" ? (
              <iframe className="h-[520px] w-full rounded-lg border border-border" title="任务预览" srcDoc={taskPreview.preview.html} sandbox="" />
            ) : (
              <p className="rounded-lg border border-border bg-muted p-3 text-sm text-muted-foreground">
                {previewBusy ? "加载预览中..." : taskPreview?.preview.status === "missing" ? "暂无 index.html 预览" : "暂无预览"}
              </p>
            )}
          </TabsContent>

          <TabsContent value="deploy" forceMount className="data-[state=inactive]:hidden">
            <div className="flex flex-col gap-3">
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
            </div>
          </TabsContent>

          <TabsContent value="output" forceMount className="data-[state=inactive]:hidden">
            <pre className="min-h-48 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{execution?.execution.stdout || " "}</pre>
            {execution?.execution.stderr ? (
              <>
                <Separator className="my-3" />
                <p className="mb-2 text-sm">stderr</p>
                <pre className="min-h-16 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{execution.execution.stderr}</pre>
              </>
            ) : null}
          </TabsContent>

          <TabsContent value="logs" forceMount className="data-[state=inactive]:hidden">
            <pre className="min-h-48 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{logsText || " "}</pre>
          </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </section>
  );
};

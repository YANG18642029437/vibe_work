import { FileText, Folder } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { TaskRecord, WorkspaceFileItem } from "@/types/workbench";

interface ProjectFileExplorerProps {
  selectedTask: TaskRecord | null;
  workspaceRootPath: string;
  workspaceFiles: WorkspaceFileItem[];
  selectedFilePath: string | null;
  selectedFileContent: string;
  fileBusy: boolean;
  onOpenWorkspaceFile: (taskId: string, filePath: string) => void;
}

export const ProjectFileExplorer = ({
  selectedTask,
  workspaceRootPath,
  workspaceFiles,
  selectedFilePath,
  selectedFileContent,
  fileBusy,
  onOpenWorkspaceFile
}: ProjectFileExplorerProps) => (
  <section className="flex min-h-[720px] flex-col" aria-label="工作区文件">
    <Card className="min-h-0 flex-1">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Folder />
          工作区文件
        </CardTitle>
        <CardDescription>{workspaceRootPath}</CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 pt-0">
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
                <span className="flex min-w-0 items-center gap-2">
                  {item.isDir ? <Folder /> : <FileText />}
                  <span className="truncate">{item.isDir ? `${item.name}/` : item.name}</span>
                </span>
                <span className="text-xs text-muted-foreground">{item.isDir ? "目录" : `${item.size} B`}</span>
              </Button>
            );
          })}
          {workspaceFiles.length === 0 ? <p className="text-sm text-muted-foreground">{fileBusy ? "加载文件中..." : "暂无文件"}</p> : null}
        </div>

        <section className="min-h-0 flex-1" aria-label="文件内容">
          <p className="mb-2 text-sm text-muted-foreground">{selectedFilePath ?? "content"}</p>
          <pre className="min-h-56 overflow-x-auto rounded-lg border border-border bg-muted p-3 text-xs">{selectedFileContent || " "}</pre>
        </section>
      </CardContent>
    </Card>
  </section>
);

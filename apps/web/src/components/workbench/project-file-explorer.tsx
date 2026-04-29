import { useState } from "react";
import { FilePlus2, FileText, Folder, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { TaskRecord, WorkspaceFileItem } from "@/types/workbench";

interface ProjectFileExplorerProps {
  selectedTask: TaskRecord | null;
  workspaceRootPath: string;
  workspaceFiles: WorkspaceFileItem[];
  selectedFilePath: string | null;
  selectedFileContent: string;
  fileBusy: boolean;
  fileWriteBusy: boolean;
  onOpenWorkspaceFile: (taskId: string, filePath: string) => void;
  onFileContentChange: (value: string) => void;
  onSaveWorkspaceFile: () => void;
  onCreateWorkspaceFile: (path: string) => void;
}

export const ProjectFileExplorer = ({
  selectedTask,
  workspaceRootPath,
  workspaceFiles,
  selectedFilePath,
  selectedFileContent,
  fileBusy,
  fileWriteBusy,
  onOpenWorkspaceFile,
  onFileContentChange,
  onSaveWorkspaceFile,
  onCreateWorkspaceFile
}: ProjectFileExplorerProps) => {
  const [newFilePath, setNewFilePath] = useState("");

  return (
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
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-2">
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

          <div className="flex items-center gap-2">
            <Input
              value={newFilePath}
              placeholder="新建文件路径，例如 src/main.ts"
              onChange={(event) => setNewFilePath(event.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!selectedTask || newFilePath.trim().length === 0 || fileWriteBusy}
              onClick={() => {
                const normalizedPath = newFilePath.trim();
                if (!normalizedPath) {
                  return;
                }
                onCreateWorkspaceFile(normalizedPath);
                setNewFilePath("");
              }}
            >
              <FilePlus2 data-icon="inline-start" />
              新建
            </Button>
          </div>

          <section className="min-h-0 flex-1" aria-label="文件内容">
            <p className="mb-2 text-sm text-muted-foreground">{selectedFilePath ?? "请选择一个文件查看或编辑"}</p>
            <Textarea
              className="min-h-56 font-mono text-xs"
              value={selectedFileContent}
              onChange={(event) => onFileContentChange(event.target.value)}
              disabled={!selectedTask || !selectedFilePath}
            />
            <div className="mt-2 flex justify-end">
              <Button type="button" disabled={!selectedTask || !selectedFilePath || fileBusy || fileWriteBusy} onClick={onSaveWorkspaceFile}>
                <Save data-icon="inline-start" />
                {fileWriteBusy ? "保存中..." : "保存"}
              </Button>
            </div>
          </section>
        </CardContent>
      </Card>
    </section>
  );
};

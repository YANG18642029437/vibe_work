import { Folder, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { projectTypes } from "@/lib/workbench/constants";
import type { ProjectRecord } from "@/types/workbench";

interface ProjectListPanelProps {
  projects: ProjectRecord[];
  selectedProjectId: string | null;
  onSelectProject: (project: ProjectRecord) => void;
  onRefreshProjects: () => void;
}

export const ProjectListPanel = ({ projects, selectedProjectId, onSelectProject, onRefreshProjects }: ProjectListPanelProps) => (
  <Card className="bg-card text-card-foreground">
    <CardHeader className="pb-2">
      <CardTitle className="flex items-center gap-2 text-base">
        <Folder className="size-4" />
        vibe_work
      </CardTitle>
      <CardDescription className="flex items-center justify-between">
        项目
        <Button variant="outline" size="icon" aria-label="刷新项目" onClick={onRefreshProjects}>
          <RefreshCw />
        </Button>
      </CardDescription>
    </CardHeader>
    <CardContent className="flex flex-col gap-2">
      {projects.map((project) => (
        <Button
          key={project.projectId}
          type="button"
          variant={selectedProjectId === project.projectId ? "default" : "ghost"}
          className="h-auto justify-start px-3 py-2 text-left"
          onClick={() => onSelectProject(project)}
        >
          <span className="truncate">{project.name}</span>
          <span className="truncate text-xs opacity-70">{projectTypes.find((type) => type.value === project.type)?.label ?? project.type}</span>
        </Button>
      ))}
      {projects.length === 0 ? <p className="text-sm text-muted-foreground">暂无项目</p> : null}
    </CardContent>
  </Card>
);

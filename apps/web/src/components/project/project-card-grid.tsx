import { useState } from "react"
import { ArrowRight, Bot, Clock, FolderKanban, Trash2 } from "lucide-react"
import { Link } from "react-router-dom"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import type { ProjectCardView } from "@/lib/api/control-plane-client"

interface ProjectCardGridProps {
  projects: ProjectCardView[]
  loading?: boolean
  deletingProjectId?: string
  onDeleteProject?: (project: ProjectCardView) => void
}

export function ProjectCardGrid({ projects, loading, deletingProjectId, onDeleteProject }: ProjectCardGridProps) {
  const [projectToDelete, setProjectToDelete] = useState<ProjectCardView | null>(null)

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-16 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-8 text-center">
        <FolderKanban className="size-10 text-muted-foreground" />
        <div className="text-lg font-medium">还没有项目</div>
        <p className="max-w-md text-sm text-muted-foreground">
          先创建项目元数据。sandbox 和 agent session 会在进入项目工作台时创建。
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => (
          <Card key={project.projectId} className="overflow-hidden">
            <CardHeader className="gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="truncate text-base">{project.name}</CardTitle>
                  <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted-foreground">
                    {project.description || "暂无描述"}
                  </p>
                </div>
                <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-muted">
                  <Bot className="size-5" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Badge variant="secondary">{project.provider}</Badge>
              <Badge variant="outline">{statusText(project.sandboxStatus)}</Badge>
              <Badge variant="outline">{project.runnerMode}</Badge>
            </CardContent>
            <CardFooter className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5 shrink-0" />
                <span className="truncate">最近编辑 {formatDate(project.lastEditedAt)}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {onDeleteProject ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-sm"
                    aria-label={`删除项目 ${project.name}`}
                    disabled={deletingProjectId === project.projectId}
                    onClick={() => setProjectToDelete(project)}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/projects/${project.projectId}`}>
                    打开
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>
      <Dialog open={Boolean(projectToDelete)} onOpenChange={(open) => !open && setProjectToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除项目</DialogTitle>
            <DialogDescription>
              删除后会清理项目运行态和绑定的 workspace。K8s PVC 需要官方持久化清理能力确认后才会移除。
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border bg-muted/40 p-3 text-sm font-medium">{projectToDelete?.name}</div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">取消</Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(projectToDelete && deletingProjectId === projectToDelete.projectId)}
              onClick={() => {
                if (!projectToDelete || !onDeleteProject) {
                  return
                }
                onDeleteProject(projectToDelete)
                setProjectToDelete(null)
              }}
            >
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

function statusText(status: string) {
  const mapping: Record<string, string> = {
    not_started: "未启动",
    creating: "创建中",
    ready: "Ready",
    expired: "已过期",
    deleted: "已删除",
  }
  return mapping[status] ?? status
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

import { ArrowRight, Bot, Clock, FolderKanban } from "lucide-react"
import { Link } from "react-router-dom"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import type { ProjectCardView } from "@/lib/api/control-plane-client"

interface ProjectCardGridProps {
  projects: ProjectCardView[]
  loading?: boolean
}

export function ProjectCardGrid({ projects, loading }: ProjectCardGridProps) {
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
            <Button asChild variant="secondary" size="sm">
              <Link to={`/projects/${project.projectId}`}>
                打开
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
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

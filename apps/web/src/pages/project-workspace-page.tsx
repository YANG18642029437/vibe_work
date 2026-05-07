import { useEffect, useRef } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Bot, Cloud, Loader2, RotateCcw, TriangleAlert } from "lucide-react"
import { AgentDialogPanel } from "@/components/chat/agent-dialog-panel"
import { WorkspaceFilesPanel } from "@/components/files/workspace-files-panel"
import { RuntimePreviewPlaceholder } from "@/components/preview/runtime-preview-placeholder"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAgentSessionStream } from "@/hooks/use-agent-session-stream"
import { useProjectWorkspaceSession } from "@/hooks/use-project-workspace-session"

export function ProjectWorkspacePage() {
  const { projectId = "" } = useParams()
  const { projectQuery, sessionMutation, filesQuery } = useProjectWorkspaceSession(projectId)
  const sessionStartedRef = useRef(false)
  const runtimeState = useAgentSessionStream(sessionMutation.data)

  useEffect(() => {
    if (!projectId || sessionStartedRef.current) {
      return
    }
    sessionStartedRef.current = true
    sessionMutation.mutate()
  }, [projectId, sessionMutation])

  const sessionView = sessionMutation.data
  const project = sessionView?.project ?? projectQuery.data
  const connecting = sessionMutation.isPending || projectQuery.isLoading

  return (
    <main className="flex h-svh min-h-[720px] flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="ghost" size="icon" aria-label="返回项目列表">
            <Link to="/">
              <ArrowLeft />
            </Link>
          </Button>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted">
            <Bot className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{project?.name ?? "项目工作台"}</div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{project?.provider ?? "provider"}</span>
              <span>{sessionView?.session.runnerMode ?? projectQuery.data?.runnerMode ?? "runner"}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={sessionView?.sandbox.sandboxStatus === "ready" ? "secondary" : "outline"}>
            {sessionView?.sandbox.sandboxStatus ?? "connecting"}
          </Badge>
          <Button variant="outline" disabled>
            <Cloud data-icon="inline-start" />
            部署
          </Button>
        </div>
      </header>

      {sessionMutation.isError ? (
        <Alert variant="destructive" className="m-4">
          <TriangleAlert className="size-4" />
          <AlertTitle>运行环境创建失败</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>{sessionMutation.error.message}</span>
            <Button
              variant="secondary"
              className="w-fit"
              onClick={() => {
                sessionStartedRef.current = true
                sessionMutation.mutate()
              }}
            >
              <RotateCcw data-icon="inline-start" />
              重试连接
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {connecting ? (
        <div className="flex items-center gap-2 border-b bg-muted px-4 py-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          正在进入项目工作台，control-plane 会在这里创建或恢复唯一 sandbox/session。
        </div>
      ) : null}

      <section className="hidden min-h-0 flex-1 lg:block">
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel defaultSize={28} minSize={22}>
            <AgentDialogPanel sessionView={sessionView} runtimeState={runtimeState} connecting={connecting} />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={24} minSize={18}>
            <WorkspaceFilesPanel
              files={filesQuery.data}
              changedFiles={runtimeState.changedFiles}
              loading={filesQuery.isFetching}
              onRefresh={() => filesQuery.refetch()}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={48} minSize={26}>
            <RuntimePreviewPlaceholder />
          </ResizablePanel>
        </ResizablePanelGroup>
      </section>

      <section className="min-h-0 flex-1 lg:hidden">
        <Tabs defaultValue="dialog" className="flex h-full flex-col">
          <TabsList className="mx-3 mt-3 grid grid-cols-3">
            <TabsTrigger value="dialog">对话</TabsTrigger>
            <TabsTrigger value="files">文件</TabsTrigger>
            <TabsTrigger value="preview">预览</TabsTrigger>
          </TabsList>
          <Separator className="mt-3" />
          <TabsContent value="dialog" className="min-h-0 flex-1">
            <AgentDialogPanel sessionView={sessionView} runtimeState={runtimeState} connecting={connecting} />
          </TabsContent>
          <TabsContent value="files" className="min-h-0 flex-1">
            <WorkspaceFilesPanel
              files={filesQuery.data}
              changedFiles={runtimeState.changedFiles}
              loading={filesQuery.isFetching}
              onRefresh={() => filesQuery.refetch()}
            />
          </TabsContent>
          <TabsContent value="preview" className="min-h-0 flex-1">
            <RuntimePreviewPlaceholder />
          </TabsContent>
        </Tabs>
      </section>
    </main>
  )
}

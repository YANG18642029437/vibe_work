import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Plus, Search, SlidersHorizontal } from "lucide-react"
import { toast } from "sonner"
import { ProjectSidebar } from "@/components/layout/project-sidebar"
import { ProjectCardGrid } from "@/components/project/project-card-grid"
import { ProjectCreateDialog, type ProjectProviderOption } from "@/components/project/project-create-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { useAgentProviderCatalog } from "@/hooks/use-agent-provider-catalog"
import type { ProviderCatalogItem } from "@/lib/api/agent-dialog-client"
import { createProject, deleteProject, listProjects, type Provider } from "@/lib/api/control-plane-client"

const PROJECT_PROVIDER_IDS: Provider[] = ["codex", "claude"]

const PROJECT_PROVIDER_COPY: Record<Provider, Pick<ProjectProviderOption, "displayName" | "description">> = {
  codex: {
    displayName: "Codex",
    description: "默认开发执行",
  },
  claude: {
    displayName: "Claude",
    description: "保留同一协议",
  },
}

export function ProjectManagementPage() {
  const [createOpen, setCreateOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [sandboxStatus, setSandboxStatus] = useState("all")
  const queryClient = useQueryClient()
  const agentDialogBaseUrl = import.meta.env.VITE_AGENT_DIALOG_BASE_URL as string | undefined

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: listProjects,
  })
  const providerCatalogQuery = useAgentProviderCatalog({
    agentDialogBaseUrl,
  })

  const createProjectMutation = useMutation({
    mutationFn: createProject,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] })
      setCreateOpen(false)
      toast.success("项目已创建")
    },
  })
  const deleteProjectMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] })
      toast.success("项目已删除")
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "项目删除失败")
    },
  })

  const projects = useMemo(() => {
    const items = projectsQuery.data?.items ?? []
    return items.filter((project) => {
      const matchesSearch =
        search.trim().length === 0 ||
        project.name.toLowerCase().includes(search.toLowerCase()) ||
        project.description.toLowerCase().includes(search.toLowerCase())
      const matchesStatus = sandboxStatus === "all" || project.sandboxStatus === sandboxStatus
      return matchesSearch && matchesStatus
    })
  }, [projectsQuery.data?.items, sandboxStatus, search])
  const providerOptions = useMemo(
    () => providerOptionsFromCatalog(providerCatalogQuery.data?.providers),
    [providerCatalogQuery.data?.providers],
  )

  return (
    <SidebarProvider>
      <ProjectSidebar onCreateProject={() => setCreateOpen(true)} />
      <SidebarInset className="min-w-0">
        <main className="flex min-h-svh flex-col gap-6 p-5 md:p-8">
          <header className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <h1 className="text-3xl font-semibold">项目开发</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                项目创建只保存元数据；进入工作台时再创建或恢复唯一 sandbox/session。
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative min-w-[260px]">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="搜索项目"
                  className="pl-8"
                />
              </div>
              <Button onClick={() => setCreateOpen(true)}>
                <Plus data-icon="inline-start" />
                新增项目
              </Button>
            </div>
          </header>

          <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Select value={sandboxStatus} onValueChange={setSandboxStatus}>
              <SelectTrigger className="w-full sm:w-[220px]">
                <SelectValue placeholder="项目状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">项目状态 全部</SelectItem>
                <SelectItem value="not_started">未启动</SelectItem>
                <SelectItem value="creating">创建中</SelectItem>
                <SelectItem value="ready">Ready</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" className="w-full sm:w-auto">
              <SlidersHorizontal data-icon="inline-start" />
              高级筛选
            </Button>
          </section>

          <ProjectCardGrid
            projects={projects}
            loading={projectsQuery.isLoading}
            deletingProjectId={deleteProjectMutation.isPending ? deleteProjectMutation.variables : undefined}
            onDeleteProject={(project) => deleteProjectMutation.mutate(project.projectId)}
          />
        </main>
      </SidebarInset>

      <ProjectCreateDialog
        open={createOpen}
        pending={createProjectMutation.isPending}
        error={createProjectMutation.error?.message}
        providerOptions={providerOptions}
        onOpenChange={setCreateOpen}
        onSubmit={(input: { name: string; description: string; provider: Provider }) => {
          createProjectMutation.mutate(input)
        }}
      />
    </SidebarProvider>
  )
}

function providerOptionsFromCatalog(providers?: ProviderCatalogItem[]): ProjectProviderOption[] | undefined {
  if (!providers) {
    return undefined
  }

  return PROJECT_PROVIDER_IDS.map((id) => {
    const catalogProvider = providers.find((provider) => provider.id === id)
    const copy = PROJECT_PROVIDER_COPY[id]
    return {
      id,
      displayName: catalogProvider?.displayName ?? copy.displayName,
      description: copy.description,
      enabled: catalogProvider?.enabled ?? true,
      statusMessage: catalogProvider?.enabled === false ? catalogProvider.statusMessage : null,
    }
  })
}

import { FolderKanban, Plus, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

interface ProjectSidebarProps {
  onCreateProject: () => void
}

export function ProjectSidebar({ onCreateProject }: ProjectSidebarProps) {
  return (
    <Sidebar collapsible="none" className="border-r">
      <SidebarHeader className="gap-4 p-4">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">Vibe Work</div>
            <div className="text-xs text-muted-foreground">Agent 工作台</div>
          </div>
        </div>
        <Button className="w-full" onClick={onCreateProject}>
          <Plus data-icon="inline-start" />
          新建项目
        </Button>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>项目</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton isActive>
                  <FolderKanban />
                  <span>项目管理</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  )
}

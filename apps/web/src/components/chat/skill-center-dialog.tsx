import { useMemo, useState, type ReactNode } from "react"
import { Blocks, Check, Loader2, RefreshCcw } from "lucide-react"
import { useAgentSkills } from "@/hooks/use-agent-skills"
import type { AgentSkillSummary } from "@/lib/api/agent-dialog-client"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

type SourceFilter = "all" | "official" | "community"
type CategoryFilter = "all" | "integration_service" | "development_feature"

interface SkillCenterDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
}

const sourceFilters: Array<{ value: SourceFilter; label: string; ariaLabel: string }> = [
  { value: "all", label: "全部", ariaLabel: "全部来源" },
  { value: "official", label: "官方", ariaLabel: "官方" },
  { value: "community", label: "社区", ariaLabel: "社区" },
]

const categoryFilters: Array<{ value: CategoryFilter; label: string; ariaLabel: string }> = [
  { value: "all", label: "全部", ariaLabel: "全部分类" },
  { value: "integration_service", label: "集成服务", ariaLabel: "集成服务" },
  { value: "development_feature", label: "开发功能", ariaLabel: "开发功能" },
]

export function SkillCenterDialog({
  open,
  onOpenChange,
  agentDialogBaseUrl,
  agentDialogSessionId,
}: SkillCenterDialogProps) {
  const [source, setSource] = useState<SourceFilter>("all")
  const [category, setCategory] = useState<CategoryFilter>("all")
  const skillState = useAgentSkills({ agentDialogBaseUrl, agentDialogSessionId })
  const skills = useMemo(() => skillState.skills.filter((skill) => {
    if (source !== "all" && skill.sourceType !== source) {
      return false
    }
    if (category !== "all" && skill.category.categoryCode !== category) {
      return false
    }
    return true
  }), [category, skillState.skills, source])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[82vh] gap-0 overflow-hidden p-0 sm:max-w-[760px]">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>技能列表</DialogTitle>
          <DialogDescription>选择当前 agent-dialog 可以安装和使用的 Skill。</DialogDescription>
        </DialogHeader>
        <div className="grid min-h-[520px] grid-cols-[180px_minmax(0,1fr)]">
          <aside className="border-r bg-muted/35 p-4">
            <div className="text-sm font-medium">来源</div>
            <div className="mt-2 grid gap-1.5">
              {sourceFilters.map((item) => (
                <FilterButton
                  key={item.value}
                  active={source === item.value}
                  ariaLabel={item.ariaLabel}
                  onClick={() => setSource(item.value)}
                >
                  {item.label}
                </FilterButton>
              ))}
            </div>
            <div className="mt-5 text-sm font-medium">分类</div>
            <div className="mt-2 grid gap-1.5">
              {categoryFilters.map((item) => (
                <FilterButton
                  key={item.value}
                  active={category === item.value}
                  ariaLabel={item.ariaLabel}
                  onClick={() => setCategory(item.value)}
                >
                  {item.label}
                </FilterButton>
              ))}
            </div>
          </aside>
          <section className="min-w-0">
            <div className="flex h-12 items-center justify-between border-b px-4">
              <div className="text-sm text-muted-foreground">
                {skillState.isLoading ? "加载中" : `已加载 ${skills.length} 个 Skill`}
              </div>
              {skillState.source === "unconfigured" ? <Badge variant="outline">未配置 control-plane</Badge> : null}
            </div>
            <ScrollArea className="h-[468px]">
              <div className="grid gap-2 p-3">
                {skillState.isError ? (
                  <div className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
                    {skillState.error instanceof Error ? skillState.error.message : "Skill 列表读取失败"}
                  </div>
                ) : skillState.isLoading ? (
                  <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    加载 Skill
                  </div>
                ) : skills.length === 0 ? (
                  <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
                    暂无可用 Skill
                  </div>
                ) : (
                  skills.map((skill) => (
                    <SkillRow
                      key={skill.skillCode}
                      skill={skill}
                      busy={skillState.isInstalling && skillState.installingSkillCode === skill.skillCode}
                      onInstall={() => skillState.installSkill(skill)}
                    />
                  ))
                )}
              </div>
            </ScrollArea>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function FilterButton({
  active,
  ariaLabel,
  onClick,
  children,
}: {
  active: boolean
  ariaLabel: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="sm"
      aria-label={ariaLabel}
      className="justify-start"
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

function SkillRow({
  skill,
  busy,
  onInstall,
}: {
  skill: AgentSkillSummary
  busy: boolean
  onInstall: () => void
}) {
  const installed = skill.installStatus === "installed" && !skill.updateAvailable
  const buttonLabel = installed ? "已添加" : skill.updateAvailable ? "可更新" : "添加"
  return (
    <div
      data-testid={`skill-row-${skill.skillCode}`}
      className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 rounded-md border bg-background p-3"
    >
      <div className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
        {installed ? <Check className="size-5" /> : skill.updateAvailable ? <RefreshCcw className="size-5" /> : <Blocks className="size-5" />}
      </div>
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{skill.displayName}</div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{skill.description}</div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge variant={skill.sourceType === "official" ? "default" : "secondary"}>
            {skill.sourceType === "official" ? "官方" : "社区"}
          </Badge>
          <Badge variant="outline">{skill.category.displayName}</Badge>
          <Badge variant="outline">{skill.latestVersionName}</Badge>
        </div>
      </div>
      <Button
        type="button"
        variant={skill.updateAvailable ? "default" : "outline"}
        size="sm"
        disabled={installed || busy}
        onClick={onInstall}
        className={cn("min-w-20", installed && "text-muted-foreground")}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : buttonLabel}
      </Button>
    </div>
  )
}

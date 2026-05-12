import { Code2, Eye, GitBranch, Plug, SquareTerminal } from "lucide-react"
import type { ComponentType, ReactNode } from "react"

export type WorkspaceToolId = "preview" | "editor" | "terminal" | "version-control" | "integration-management"

interface WorkspaceToolHubProps {
  onOpenTool: (toolId: WorkspaceToolId) => void
}

const developmentTools = [
  { id: "preview", title: "预览", description: "查看运行结果、端口和 preview URL", icon: Eye, status: "available" },
  { id: "editor", title: "编辑器", description: "回到文件树与文件预览工作区", icon: Code2, status: "available" },
  { id: "terminal", title: "终端", description: "进入 sandbox 命令行，后续接入", icon: SquareTerminal, status: "coming_soon" },
  { id: "version-control", title: "版本控制", description: "查看 Git 状态、diff 和提交历史", icon: GitBranch, status: "available" },
] as const

const integrationTools = [
  { id: "integration-management", title: "集成管理", description: "管理环境变量、API key 和外部服务", icon: Plug, status: "coming_soon" },
] as const

export function WorkspaceToolHub({ onOpenTool }: WorkspaceToolHubProps) {
  return (
    <div className="h-full overflow-auto bg-muted/20 p-6">
      <section className="mx-auto max-w-5xl space-y-8">
        <header className="rounded-2xl border border-border bg-card p-5 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Workspace tools</p>
          <h2 className="mt-2 text-2xl font-semibold">新标签页</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            把预览、文件、终端、版本控制和集成管理收束到稳定入口，让 AI 开发闭环不再散落在临时按钮里。
          </p>
        </header>

        <ToolSection title="开发工具" description="写代码、看结果、跑命令和管理变更。">
          {developmentTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpenTool={onOpenTool} />
          ))}
        </ToolSection>

        <ToolSection title="集成服务" description="管理项目运行依赖的外部配置和凭证状态。">
          {integrationTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpenTool={onOpenTool} />
          ))}
        </ToolSection>

        <ToolSection title="托管" description="部署、日志、数据分析和用量管理会在开发工具稳定后接入。">
          <div className="rounded-xl border border-dashed border-border bg-background/60 p-4 text-sm text-muted-foreground">
            托管类工具暂未开放，当前阶段优先完成 sandbox 内开发闭环。
          </div>
        </ToolSection>
      </section>
    </div>
  )
}

function ToolSection(props: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold">{props.title}</h3>
        <p className="text-sm text-muted-foreground">{props.description}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">{props.children}</div>
    </section>
  )
}

function ToolCard(props: {
  tool: {
    id: WorkspaceToolId
    title: string
    description: string
    icon: ComponentType<{ className?: string }>
    status: "available" | "coming_soon"
  }
  onOpenTool: (toolId: WorkspaceToolId) => void
}) {
  const Icon = props.tool.icon
  const available = props.tool.status === "available"
  return (
    <button
      type="button"
      className="group flex min-h-28 items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-70"
      disabled={!available}
      onClick={() => props.onOpenTool(props.tool.id)}
    >
      <span className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl border bg-background">
          <Icon className="size-5 text-muted-foreground" />
        </span>
        <span>
          <span className="flex items-center gap-2 text-sm font-semibold">
            {props.tool.title}
            {!available ? (
              <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                即将开放
              </span>
            ) : null}
          </span>
          <span className="mt-1 block text-xs leading-5 text-muted-foreground">{props.tool.description}</span>
        </span>
      </span>
      <span className="text-xl text-muted-foreground transition group-hover:text-foreground">+</span>
    </button>
  )
}

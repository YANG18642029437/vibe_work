import { Code2, Eye, GitBranch, Network, Plug, Settings2, SquareTerminal } from "lucide-react"
import type { ComponentType, ReactNode } from "react"
import {
  DEFAULT_WORKSPACE_TOOL_AVAILABILITY,
  isWorkspaceToolAvailable,
  type WorkspaceToolAvailability,
  type WorkspaceToolId,
} from "@/lib/workspace-tool-availability"

export type { WorkspaceToolId } from "@/lib/workspace-tool-availability"

interface WorkspaceToolHubProps {
  onOpenTool: (toolId: WorkspaceToolId) => void
  toolAvailability?: Partial<WorkspaceToolAvailability>
}

interface AgentDialogSettingsPanelProps {
  showHiddenFiles?: boolean
  workspaceSystemPromptContent?: string | null
  workspaceSystemPromptUpdatedAt?: string | null
  settingsSaving?: boolean
  settingsError?: string | null
  onShowHiddenFilesChange?: (showHiddenFiles: boolean) => void
}

const developmentTools = [
  { id: "preview", title: "预览", description: "查看运行结果、端口和 preview URL", icon: Eye, status: "available" },
  { id: "editor", title: "编辑器", description: "回到文件树与文件预览工作区", icon: Code2, status: "available" },
  { id: "terminal", title: "终端", description: "放大底部 sandbox 命令行", icon: SquareTerminal, status: "available" },
  { id: "version-control", title: "版本控制", description: "查看 Git 状态、diff 和提交历史", icon: GitBranch, status: "available" },
] as const

const integrationTools = [
  { id: "local-intranet", title: "内网穿透", description: "配置当前电脑可访问的内网 HTTP API", icon: Network, status: "available" },
  { id: "integration-management", title: "集成管理", description: "管理环境变量、API key 和外部服务", icon: Plug, status: "coming_soon" },
] as const

export function WorkspaceToolHub({
  onOpenTool,
  toolAvailability,
}: WorkspaceToolHubProps) {
  const resolvedAvailability = {
    ...DEFAULT_WORKSPACE_TOOL_AVAILABILITY,
    ...toolAvailability,
  }
  const visibleDevelopmentTools = developmentTools.filter((tool) =>
    isWorkspaceToolAvailable(resolvedAvailability, tool.id),
  )
  const visibleIntegrationTools = integrationTools.filter((tool) =>
    isWorkspaceToolAvailable(resolvedAvailability, tool.id),
  )

  return (
    <div className="h-full overflow-auto bg-muted/20 p-6">
      <section className="mx-auto max-w-5xl space-y-8">
        <ToolSection title="开发工具" description="写代码、看结果、跑命令和管理变更。">
          {visibleDevelopmentTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpenTool={onOpenTool} />
          ))}
        </ToolSection>

        <ToolSection title="集成服务" description="管理项目运行依赖的外部配置和凭证状态。">
          {visibleIntegrationTools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpenTool={onOpenTool} />
          ))}
        </ToolSection>

        <ToolSection title="配置" description="调整 agent-dialog 在当前工作区里的运行行为。">
          <button
            type="button"
            aria-label="Agent Dialog 设置"
            className="group flex min-h-28 items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:bg-accent"
            onClick={() => onOpenTool("agent-dialog-settings")}
          >
            <span className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-xl border bg-background">
                <Settings2 className="size-5 text-muted-foreground" />
              </span>
              <span>
                <span className="flex items-center gap-2 text-sm font-semibold">Agent Dialog 设置</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  配置文件树、运行态和 agent-dialog 工作区行为
                </span>
              </span>
            </span>
            <span className="text-xl text-muted-foreground transition group-hover:text-foreground">+</span>
          </button>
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

export function AgentDialogSettingsPanel({
  showHiddenFiles = false,
  workspaceSystemPromptContent,
  workspaceSystemPromptUpdatedAt,
  settingsSaving = false,
  settingsError,
  onShowHiddenFilesChange,
}: AgentDialogSettingsPanelProps) {
  return (
    <div className="h-full overflow-auto bg-muted/20 p-6">
      <section className="mx-auto max-w-4xl space-y-5">
        <div>
          <h2 className="text-xl font-semibold">Agent Dialog 设置</h2>
          <p className="mt-1 text-sm text-muted-foreground">当前工作区配置会保存到 runtime config</p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium">显示隐藏文件和文件夹</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                开启后，文件树会展示 .env、.vscode、.github、.agent-state 等隐藏项。
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="显示隐藏文件和文件夹"
              aria-checked={showHiddenFiles}
              disabled={settingsSaving}
              className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full border bg-muted transition aria-checked:bg-primary disabled:opacity-60"
              onClick={() => onShowHiddenFilesChange?.(!showHiddenFiles)}
            >
              <span
                className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-background shadow transition-transform ${showHiddenFiles ? "translate-x-5" : ""}`}
              />
            </button>
          </div>
        </div>

        {settingsError ? (
          <div className="rounded-md border border-destructive/40 bg-card px-3 py-2 text-xs text-destructive">
            {settingsError}
          </div>
        ) : null}

        <div className="rounded-xl border bg-card p-5">
          <div className="text-sm font-medium">同步状态</div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            保存后会写入 agent-dialog runtime config，并通过统一同步接口同步到数据库。
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-sm font-medium">Workspace System Prompt</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                agent-dialog 注入给 provider 的 workspace runtime instructions。
              </p>
            </div>
            {workspaceSystemPromptUpdatedAt ? (
              <div className="shrink-0 text-xs text-muted-foreground">{workspaceSystemPromptUpdatedAt}</div>
            ) : null}
          </div>
          <pre className="mt-4 max-h-72 overflow-auto rounded-lg border bg-background p-3 text-xs leading-5 text-muted-foreground">
            {workspaceSystemPromptContent?.trim() || "尚未生成 workspace system prompt"}
          </pre>
        </div>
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
      aria-label={props.tool.title}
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

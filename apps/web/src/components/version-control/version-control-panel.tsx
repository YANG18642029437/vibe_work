import { useEffect, useState } from "react"
import type { ReactNode } from "react"
import { GitBranch, RefreshCcw, SendHorizontal } from "lucide-react"
import { DiffViewer } from "./diff-viewer"
import { GitRemoteForm } from "./git-remote-form"
import type { GitRemoteConfig, UpdateGitRemoteConfigInput } from "@/lib/api/control-plane-client"
import type { WorkspaceGitDiff, WorkspaceGitLog, WorkspaceGitStatus } from "@/lib/api/agent-dialog-client"

interface VersionControlPanelProps {
  projectId: string
  gitStatus?: WorkspaceGitStatus | null
  gitLog?: WorkspaceGitLog | null
  gitRemote?: GitRemoteConfig | null
  loading?: boolean
  error?: string | null
  loadStatus: () => Promise<void>
  loadDiff: (path: string) => Promise<WorkspaceGitDiff>
  saveRemote: (input: UpdateGitRemoteConfigInput) => Promise<void>
  sendAiTask: (text: string) => void
}

export function VersionControlPanel({
  projectId,
  gitStatus,
  gitLog,
  gitRemote,
  loading,
  error,
  loadStatus,
  loadDiff,
  saveRemote,
  sendAiTask,
}: VersionControlPanelProps) {
  const [selectedDiff, setSelectedDiff] = useState<WorkspaceGitDiff | null>(null)
  const [diffLoadingPath, setDiffLoadingPath] = useState<string | null>(null)

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  async function openDiff(path: string) {
    setDiffLoadingPath(path)
    try {
      setSelectedDiff(await loadDiff(path))
    } finally {
      setDiffLoadingPath(null)
    }
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[340px_1fr] gap-4 bg-muted/20 p-4">
      <aside className="min-h-0 space-y-4 overflow-auto">
        <section className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitBranch className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">版本控制</h2>
            </div>
            <button
              className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
              type="button"
              onClick={() => void loadStatus()}
            >
              <RefreshCcw className="mr-1 inline size-3" />
              刷新
            </button>
          </div>
          <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between gap-3">
              <dt>项目</dt>
              <dd className="truncate text-foreground">{projectId}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>分支</dt>
              <dd className="text-foreground">{gitStatus?.git.branch ?? "未知"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>HEAD</dt>
              <dd className="text-foreground">{gitStatus?.git.head ?? "无提交"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>状态</dt>
              <dd className={gitStatus?.git.clean ? "text-emerald-500" : "text-amber-500"}>
                {gitStatus?.git.clean ? "工作区干净" : "存在未提交变更"}
              </dd>
            </div>
          </dl>
          {loading ? <div className="mt-2 text-xs text-muted-foreground">正在读取 Git 状态...</div> : null}
          {error ? <div className="mt-2 rounded-md border border-destructive/40 p-2 text-xs text-destructive">{error}</div> : null}
        </section>

        <GitRemoteForm config={gitRemote} onSave={saveRemote} />

        <section className="space-y-2 rounded-xl border border-border bg-card p-3">
          <h3 className="text-sm font-semibold">变更文件</h3>
          {gitStatus?.files.length ? (
            gitStatus.files.map((file) => (
              <button
                key={`${file.path}:${file.status}`}
                type="button"
                className="block w-full rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-accent"
                onClick={() => void openDiff(file.path)}
              >
                <span className="block truncate text-foreground">{file.path}</span>
                <span className="text-muted-foreground">
                  {diffLoadingPath === file.path ? "读取 diff..." : file.status}
                  {file.staged ? " · staged" : ""}
                  {file.unstaged ? " · unstaged" : ""}
                </span>
              </button>
            ))
          ) : (
            <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
              暂无变更文件。
            </div>
          )}
        </section>

        <section className="space-y-2 rounded-xl border border-border bg-card p-3">
          <h3 className="text-sm font-semibold">交给 AI</h3>
          <AiTaskButton onClick={() => sendAiTask("请检查当前 Git 变更，生成合适 commit message，并完成提交。")}>
            提交当前变更
          </AiTaskButton>
          <AiTaskButton onClick={() => sendAiTask("请检查 remote 配置和当前分支，然后把当前提交推送到远端。")}>
            推送到远端
          </AiTaskButton>
        </section>
      </aside>

      <main className="min-h-0 overflow-auto rounded-xl border border-border bg-card p-4">
        {selectedDiff ? (
          <DiffViewer diff={selectedDiff.diff} truncated={selectedDiff.truncated} />
        ) : (
          <div className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
            选择左侧变更文件查看 diff。
          </div>
        )}

        <section className="mt-6 space-y-2">
          <h3 className="text-sm font-semibold">提交历史</h3>
          {gitLog?.commits.length ? (
            gitLog.commits.map((commit) => (
              <div key={`${commit.hash}:${commit.committedAt}`} className="rounded-md border border-border p-3 text-xs">
                <div className="font-medium">{commit.message}</div>
                <div className="mt-1 text-muted-foreground">
                  {commit.hash} · {commit.authorName} · {commit.committedAt}
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
              暂无提交历史。
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

function AiTaskButton(props: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full items-center justify-between rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-accent"
      onClick={props.onClick}
    >
      <span>{props.children}</span>
      <SendHorizontal className="size-3 text-muted-foreground" />
    </button>
  )
}

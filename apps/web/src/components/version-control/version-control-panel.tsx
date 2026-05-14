import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, ChevronDown, ChevronUp, GitBranch, RefreshCcw, Search, Unlink } from "lucide-react"
import { DiffViewer } from "./diff-viewer"
import { GitRemoteForm } from "./git-remote-form"
import type {
  GitRemoteConfig,
  UpdateGitRemoteConfigInput,
  WorkspaceGitCommitDiff,
  WorkspaceGitLog,
  WorkspaceGitStatus,
} from "@/lib/api/agent-dialog-client"

interface VersionControlPanelProps {
  projectId: string
  gitStatus?: WorkspaceGitStatus | null
  gitLog?: WorkspaceGitLog | null
  gitRemote?: GitRemoteConfig | null
  loading?: boolean
  syncing?: boolean
  error?: string | null
  loadStatus: () => Promise<void>
  loadCommitDiff: (hash: string) => Promise<WorkspaceGitCommitDiff>
  saveRemote: (input: UpdateGitRemoteConfigInput) => Promise<void>
  syncRemote: () => Promise<void>
}

export function VersionControlPanel({
  projectId,
  gitStatus,
  gitLog,
  gitRemote,
  loading,
  syncing,
  error,
  loadStatus,
  loadCommitDiff,
  saveRemote,
  syncRemote,
}: VersionControlPanelProps) {
  const [selectedCommitDiff, setSelectedCommitDiff] = useState<WorkspaceGitCommitDiff | null>(null)
  const [selectedCommitHash, setSelectedCommitHash] = useState<string | null>(null)
  const [commitLoadingHash, setCommitLoadingHash] = useState<string | null>(null)
  const [remoteFormOpen, setRemoteFormOpen] = useState(false)
  const [remoteSaving, setRemoteSaving] = useState(false)
  const [search, setSearch] = useState("")
  const [diffViewMode, setDiffViewMode] = useState<"unified" | "split">("split")
  const [expandedFilePath, setExpandedFilePath] = useState<string | null>(null)

  const remoteBound = Boolean(gitRemote?.remoteUrl)
  const selectedCommit = gitLog?.commits.find((commit) => commit.hash === selectedCommitHash) ?? gitLog?.commits[0] ?? null
  const filteredCommits = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const commits = gitLog?.commits ?? []
    if (!keyword) {
      return commits
    }
    return commits.filter((commit) =>
      [commit.hash, commit.message, commit.authorName, commit.authorEmail].some((value) =>
        value.toLowerCase().includes(keyword),
      ),
    )
  }, [gitLog?.commits, search])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  async function openCommit(hash: string) {
    setSelectedCommitHash(hash)
    setSelectedCommitDiff(null)
    setExpandedFilePath(null)
    setCommitLoadingHash(hash)
    try {
      const diff = await loadCommitDiff(hash)
      setSelectedCommitDiff(diff)
      setExpandedFilePath(diff.files[0]?.path ?? null)
    } finally {
      setCommitLoadingHash(null)
    }
  }

  async function saveRemoteAndClose(input: UpdateGitRemoteConfigInput) {
    await saveRemote(input)
    setRemoteFormOpen(false)
  }

  async function unbindRemote() {
    setRemoteSaving(true)
    try {
      await saveRemote({
        remoteUrl: "",
        remoteName: gitRemote?.remoteName ?? "origin",
        credentialType: "none",
      })
      setRemoteFormOpen(false)
    } finally {
      setRemoteSaving(false)
    }
  }

  return (
    <div className="h-full min-h-0 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">版本控制</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {projectId} · {gitStatus?.git.branch ?? "未知分支"} · HEAD {gitStatus?.git.head ?? "无提交"}
            </p>
          </div>
          <button
            className="rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-accent"
            type="button"
            onClick={() => void loadStatus()}
          >
            <RefreshCcw className="mr-1 inline size-3" />
            刷新
          </button>
        </header>

        <section className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <CheckCircle2 className={remoteBound ? "size-5 shrink-0 text-teal-500" : "size-5 shrink-0 text-muted-foreground"} />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {remoteBound ? `${gitRemote?.remoteName ?? "origin"} 已绑定远程仓库` : "尚未绑定远程仓库"}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {remoteBound ? gitRemote?.remoteUrl : "绑定后可让 AI 使用 remote 上下文执行后续 Git 任务"}
              </div>
            </div>
          </div>
          {remoteBound ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-accent disabled:opacity-50"
                type="button"
                disabled={syncing}
                onClick={() => void syncRemote()}
              >
                <RefreshCcw className="mr-1 inline size-4" />
                {syncing ? "同步中..." : "同步配置"}
              </button>
              <button
                className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-accent disabled:opacity-50"
                type="button"
                disabled={remoteSaving}
                onClick={() => void unbindRemote()}
              >
                <Unlink className="mr-1 inline size-4" />
                {remoteSaving ? "解绑中..." : "解绑"}
              </button>
            </div>
          ) : (
            <button
              className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground"
              type="button"
              onClick={() => setRemoteFormOpen(true)}
            >
              绑定仓库
            </button>
          )}
        </section>

        {remoteFormOpen ? (
          <GitRemoteForm config={gitRemote} onSave={saveRemoteAndClose} onCancel={() => setRemoteFormOpen(false)} />
        ) : null}

        {loading ? <div className="text-xs text-muted-foreground">正在读取 Git 状态...</div> : null}
        {error ? <div className="rounded-md border border-destructive/40 p-2 text-xs text-destructive">{error}</div> : null}

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <GitBranch className="size-4 text-muted-foreground" />
              {gitStatus?.git.branch ?? "Main"}
            </div>
            <label className="flex w-64 items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
              <Search className="size-4" />
              <input
                className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="搜索内容"
              />
            </label>
          </div>

          <div className="relative space-y-3 pl-5 before:absolute before:left-2 before:top-3 before:bottom-3 before:w-px before:bg-border">
            {filteredCommits.length ? (
              filteredCommits.map((commit) => (
                <button
                  key={`${commit.hash}:${commit.committedAt}`}
                  type="button"
                  className="relative block w-full rounded-md border border-border bg-card px-4 py-3 text-left text-sm hover:bg-accent"
                  onClick={() => void openCommit(commit.hash)}
                >
                  <span className="absolute -left-[1.35rem] top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-foreground" />
                  <span className="font-semibold">{commit.hash}</span>
                  <span className="ml-2 text-foreground">{commit.message}</span>
                  <span className="float-right text-xs text-muted-foreground">
                    {commit.authorName} · {formatCommitTime(commit.committedAt)}
                  </span>
                </button>
              ))
            ) : (
              <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                暂无提交历史。
              </div>
            )}
          </div>
        </section>

        {selectedCommit ? (
          <section className="space-y-4 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3">
              <div className="min-w-0">
                <span className="font-semibold">{selectedCommit.hash}</span>
                <span className="ml-2 text-sm">{selectedCommit.message}</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {selectedCommit.authorName} · {formatCommitTime(selectedCommit.committedAt)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">变更文件数：{selectedCommitDiff?.files.length ?? 0}</h3>
              <div className="flex items-center rounded-xl bg-muted p-1 text-xs">
                <button
                  type="button"
                  className={`rounded-lg px-4 py-2 ${diffViewMode === "unified" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                  onClick={() => setDiffViewMode("unified")}
                >
                  统一
                </button>
                <button
                  type="button"
                  className={`rounded-lg px-4 py-2 ${diffViewMode === "split" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                  onClick={() => setDiffViewMode("split")}
                >
                  分屏
                </button>
              </div>
            </div>

            {selectedCommitDiff?.files.length ? (
              <div className="overflow-hidden rounded-xl border border-border bg-background">
                {selectedCommitDiff.files.map((file) => {
                  const expanded = expandedFilePath === file.path
                  const fileDiff = getDiffForFile(selectedCommitDiff.diff, file.path)
                  const stats = countDiffLines(fileDiff)
                  return (
                    <section key={`${selectedCommit.hash}:${file.path}:${file.status}`} className="border-b border-border last:border-b-0">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-3 bg-card px-4 py-3 text-left text-xs hover:bg-accent"
                        onClick={() => setExpandedFilePath(expanded ? null : file.path)}
                      >
                        <span className="min-w-0 flex-1 truncate font-medium">{file.path}</span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className="text-emerald-500">+{stats.additions}</span>
                          <span className="text-red-500">-{stats.deletions}</span>
                          <span className="rounded-full bg-orange-500/15 px-2 py-1 text-[10px] text-orange-500">
                            {commitLoadingHash === selectedCommit.hash ? "读取 diff..." : normalizeCommitFileStatus(file.status)}
                          </span>
                          {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                        </span>
                      </button>
                      {expanded ? (
                        <div className="border-t border-border">
                          <DiffViewer
                            diff={fileDiff || selectedCommitDiff.diff}
                            filePath={file.path}
                            truncated={selectedCommitDiff.truncated}
                            viewMode={diffViewMode}
                          />
                        </div>
                      ) : null}
                    </section>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                当前没有可展示的工作区 diff。
              </div>
            )}
          </section>
        ) : null}
      </div>
    </div>
  )
}

function formatCommitTime(value: string) {
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) {
    return value
  }
  return time.toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  })
}

function normalizeCommitFileStatus(status: string) {
  if (status.startsWith("M")) return "修改"
  if (status.startsWith("A")) return "新增"
  if (status.startsWith("D")) return "删除"
  if (status.startsWith("R")) return "重命名"
  return status
}

function getDiffForFile(diff: string, path: string) {
  const chunks = splitGitDiff(diff)
  return chunks.find((chunk) => diffChunkMatchesPath(chunk, path)) ?? ""
}

function splitGitDiff(diff: string) {
  const matches = Array.from(diff.matchAll(/^diff --git .+$/gm))
  if (!matches.length) {
    return diff ? [diff] : []
  }
  return matches.map((match, index) => {
    const start = match.index ?? 0
    const end = matches[index + 1]?.index ?? diff.length
    return diff.slice(start, end).trimEnd()
  })
}

function diffChunkMatchesPath(chunk: string, path: string) {
  return [
    ` a/${path} `,
    ` b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
    `rename from ${path}`,
    `rename to ${path}`,
  ].some((needle) => chunk.includes(needle))
}

function countDiffLines(diff: string) {
  return diff.split("\n").reduce(
    (stats, line) => {
      if (line.startsWith("+") && !line.startsWith("+++")) {
        stats.additions += 1
      }
      if (line.startsWith("-") && !line.startsWith("---")) {
        stats.deletions += 1
      }
      return stats
    },
    { additions: 0, deletions: 0 },
  )
}

import { Fragment, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react"
import { ChevronDown, ChevronRight, Copy, File, FilePlus2, Folder, FolderPlus, Minimize2, Pencil, RefreshCcw, Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  listWorkspaceFiles,
  previewWorkspaceFile,
  type WorkspaceFileEntry,
  type WorkspaceFileList,
  type WorkspaceFilePreview,
} from "@/lib/api/agent-dialog-client"
import { cn } from "@/lib/utils"

interface WorkspaceFilesPanelProps {
  files?: WorkspaceFileList
  agentDialogBaseUrl?: string
  agentDialogSessionId?: string
  runtimeAccessToken?: string
  showHiddenFiles?: boolean
  loading?: boolean
  onRefresh: () => void
  onFileOpen?: (file: OpenedWorkspaceFile) => void
  onCreateFile?: (directoryPath: string) => Promise<void> | void
  onCreateDirectory?: (directoryPath: string) => Promise<void> | void
  onUploadFiles?: (directoryPath: string, files: File[]) => Promise<void> | void
  onRenameEntry?: (path: string, type: "file" | "directory") => Promise<void> | void
  onDeleteEntry?: (path: string, type: "file" | "directory") => Promise<void> | void
  onCopyPath?: (path: string) => Promise<void> | void
  onReferencePath?: (path: string, type: "file" | "directory") => void
}

export interface OpenedWorkspaceFile {
  path: string
  status: "loading" | "ready" | "failed"
  preview?: WorkspaceFilePreview
  rawUrl?: string
  error?: string
}

interface WorkspaceFileTreeNode {
  entry: WorkspaceFileEntry
  children: WorkspaceFileTreeNode[]
}

export function WorkspaceFilesPanel({
  files,
  agentDialogBaseUrl,
  agentDialogSessionId,
  runtimeAccessToken,
  showHiddenFiles = false,
  loading,
  onRefresh,
  onFileOpen,
  onCreateFile,
  onCreateDirectory,
  onUploadFiles,
  onRenameEntry,
  onDeleteEntry,
  onCopyPath,
  onReferencePath,
}: WorkspaceFilesPanelProps) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [expandedDirectories, setExpandedDirectories] = useState<Set<string>>(() => new Set())
  const [loadedDirectoryEntries, setLoadedDirectoryEntries] = useState<Map<string, WorkspaceFileEntry[]>>(() => new Map())
  const [loadingDirectories, setLoadingDirectories] = useState<Set<string>>(() => new Set())
  const [failedDirectories, setFailedDirectories] = useState<Map<string, string>>(() => new Map())
  const [truncatedDirectories, setTruncatedDirectories] = useState<Set<string>>(() => new Set())
  const [menu, setMenu] = useState<{ entry: WorkspaceFileEntry; x: number; y: number } | null>(null)
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const uploadDirectoryRef = useRef("")

  const entries = useMemo(() => files?.entries ?? [], [files?.entries])
  const allEntries = useMemo(() => {
    const byPath = new Map<string, WorkspaceFileEntry>()
    for (const entry of entries) {
      byPath.set(entry.path, entry)
    }
    for (const directoryEntries of loadedDirectoryEntries.values()) {
      for (const entry of directoryEntries) {
        byPath.set(entry.path, entry)
      }
    }
    return Array.from(byPath.values())
  }, [entries, loadedDirectoryEntries])
  const treeNodes = useMemo(() => buildWorkspaceFileTree(allEntries), [allEntries])
  const visibleEntries = useMemo(() => flattenVisibleWorkspaceFileTree(treeNodes, expandedDirectories), [
    expandedDirectories,
    treeNodes,
  ])

  const selectedPathActive =
    selectedPath && visibleEntries.some((entry) => entry.path === selectedPath) ? selectedPath : null

  useEffect(() => {
    setExpandedDirectories(new Set())
    setLoadedDirectoryEntries(new Map())
    setLoadingDirectories(new Set())
    setFailedDirectories(new Map())
    setTruncatedDirectories(new Set())
  }, [files?.workspacePath, files?.refreshedAt, showHiddenFiles])

  useEffect(() => {
    if (!menu) {
      return
    }
    const close = () => setMenu(null)
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close()
      }
    }
    window.addEventListener("click", close)
    window.addEventListener("keydown", onEscape)
    return () => {
      window.removeEventListener("click", close)
      window.removeEventListener("keydown", onEscape)
    }
  }, [menu])

  function onToggleDirectory(path: string) {
    setExpandedDirectories((previous) => {
      const next = new Set(previous)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
    if (!expandedDirectories.has(path)) {
      void loadDirectory(path)
    }
  }

  async function loadDirectory(path: string) {
    if (!agentDialogBaseUrl || !agentDialogSessionId || loadedDirectoryEntries.has(path) || loadingDirectories.has(path)) {
      return
    }

    setLoadingDirectories((previous) => new Set(previous).add(path))
    setFailedDirectories((previous) => {
      const next = new Map(previous)
      next.delete(path)
      return next
    })
    try {
      const result = await listWorkspaceFiles({
        agentDialogBaseUrl,
        agentDialogSessionId,
        path,
        accessToken: runtimeAccessToken,
        showHiddenFiles,
      })
      setLoadedDirectoryEntries((previous) => {
        const next = new Map(previous)
        next.set(path, result.entries)
        return next
      })
      setTruncatedDirectories((previous) => {
        const next = new Set(previous)
        if (result.truncated) {
          next.add(path)
        } else {
          next.delete(path)
        }
        return next
      })
    } catch (error) {
      setFailedDirectories((previous) => {
        const next = new Map(previous)
        next.set(path, error instanceof Error ? error.message : "目录加载失败")
        return next
      })
    } finally {
      setLoadingDirectories((previous) => {
        const next = new Set(previous)
        next.delete(path)
        return next
      })
    }
  }

  async function onSelectFile(path: string) {
    setSelectedPath(path)
    onFileOpen?.({ path, status: "loading" })
    if (!agentDialogBaseUrl || !agentDialogSessionId) {
      onFileOpen?.({
        path,
        status: "failed",
        error: "当前会话未准备好，暂时无法读取文件",
      })
      return
    }

    setReading(true)
    try {
      const result = await previewWorkspaceFile({
        agentDialogBaseUrl,
        agentDialogSessionId,
        path,
        accessToken: runtimeAccessToken,
        showHiddenFiles,
      })
      const rawUrl =
        result.preview.type === "pdf" || result.preview.type === "image"
          ? new URL(result.preview.url, agentDialogBaseUrl).toString()
          : undefined
      onFileOpen?.({
        path: result.path,
        status: "ready",
        preview: result,
        rawUrl,
      })
    } catch (error) {
      onFileOpen?.({
        path,
        status: "failed",
        error: error instanceof Error ? error.message : "文件预览失败",
      })
    } finally {
      setReading(false)
    }
  }

  function selectedDirectoryPath() {
    if (!selectedPath) {
      return ""
    }
    const selectedEntry = allEntries.find((entry) => entry.path === selectedPath)
    if (selectedEntry?.type === "directory") {
      return selectedEntry.path
    }
    return getParentWorkspacePath(selectedPath) ?? ""
  }

  function openUploadPicker(directoryPath: string) {
    uploadDirectoryRef.current = directoryPath
    uploadInputRef.current?.click()
  }

  async function onUploadInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ""
    if (files.length === 0) {
      return
    }
    await onUploadFiles?.(uploadDirectoryRef.current, files)
  }

  function closeMenuAndRun(action: () => void | Promise<void>) {
    setMenu(null)
    void action()
  }

  return (
    <section className="flex h-full min-h-0 flex-col border-r bg-background">
      <div className="flex h-14 items-center justify-between gap-3 border-b px-4">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">Sandbox Workspace</div>
          <div className="truncate text-xs text-muted-foreground">{files?.workspacePath ?? "等待 sandbox ready"}</div>
        </div>
        <div className="flex items-center gap-1">
          <input ref={uploadInputRef} type="file" multiple className="hidden" onChange={(event) => void onUploadInputChange(event)} />
          <Button variant="ghost" size="icon" onClick={() => openUploadPicker(selectedDirectoryPath())} disabled={loading} aria-label="上传文件">
            <Upload />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void onCreateFile?.(selectedDirectoryPath())} disabled={loading} aria-label="新建文件">
            <FilePlus2 />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => void onCreateDirectory?.(selectedDirectoryPath())} disabled={loading} aria-label="新建文件夹">
            <FolderPlus />
          </Button>
          <Button variant="ghost" size="icon" onClick={onRefresh} disabled={loading} aria-label="刷新文件">
            <RefreshCcw className={loading ? "animate-spin" : undefined} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setExpandedDirectories(new Set())
            }}
            disabled={loading}
            aria-label="全部折叠"
          >
            <Minimize2 />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="flex flex-col gap-1 p-4">
            {visibleEntries.length === 0 ? (
              <div className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
                暂无可展示文件，请先创建/恢复 session 后刷新
              </div>
            ) : null}
            {visibleEntries.map((entry) => {
              const collapsed = entry.type === "directory" && !expandedDirectories.has(entry.path)
              const loadingDirectory = loadingDirectories.has(entry.path)
              const directoryError = failedDirectories.get(entry.path)
              const loadedChildren = loadedDirectoryEntries.get(entry.path)
              const emptyLoadedDirectory = entry.type === "directory" && expandedDirectories.has(entry.path) && loadedChildren?.length === 0
              const truncatedDirectory = entry.type === "directory" && expandedDirectories.has(entry.path) && truncatedDirectories.has(entry.path)
              return (
              <Fragment key={entry.path}>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted",
                  entry.type === "file" ? "cursor-pointer" : "cursor-pointer text-muted-foreground",
                  selectedPathActive === entry.path ? "bg-muted" : "",
                )}
                onClick={entry.type === "file" ? () => void onSelectFile(entry.path) : () => onToggleDirectory(entry.path)}
                onContextMenu={(event) => {
                  event.preventDefault()
                  setSelectedPath(entry.path)
                  setMenu({ entry, x: event.clientX, y: event.clientY })
                }}
                style={{ paddingLeft: `${entry.depth * 12}px` }}
              >
                {entry.type === "directory" ? (
                  <>
                    {collapsed ? <ChevronRight className="size-3 shrink-0" /> : <ChevronDown className="size-3 shrink-0" />}
                    <Folder className="size-4 shrink-0" />
                  </>
                ) : (
                  <>
                    <span className="size-3 shrink-0" />
                    <File className="size-4 shrink-0" />
                  </>
                )}
                <span className="truncate">{entry.name}</span>
              </button>
              {loadingDirectory ? (
                <div className="px-2 py-1 text-xs text-muted-foreground" style={{ paddingLeft: `${(entry.depth + 1) * 12}px` }}>
                  正在加载目录...
                </div>
              ) : null}
              {directoryError ? (
                <div className="px-2 py-1 text-xs text-destructive" style={{ paddingLeft: `${(entry.depth + 1) * 12}px` }}>
                  {directoryError}
                </div>
              ) : null}
              {emptyLoadedDirectory ? (
                <div className="px-2 py-1 text-xs text-muted-foreground" style={{ paddingLeft: `${(entry.depth + 1) * 12}px` }}>
                  空目录
                </div>
              ) : null}
              {truncatedDirectory ? (
                <div className="px-2 py-1 text-xs text-muted-foreground" style={{ paddingLeft: `${(entry.depth + 1) * 12}px` }}>
                  仅展示前一部分文件，请继续使用搜索或终端定位更深内容
                </div>
              ) : null}
              </Fragment>
              )
            })}
            {reading ? (
              <div className="mt-2 rounded-md border px-3 py-2 text-xs text-muted-foreground">正在读取文件...</div>
            ) : null}
            {menu ? (
              <div
                role="menu"
                className="fixed z-50 min-w-40 rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md"
                style={{ left: menu.x, top: menu.y }}
                onClick={(event) => event.stopPropagation()}
              >
                <MenuAction
                  icon={<Pencil className="size-4" />}
                  label="引用到对话"
                  onClick={() => closeMenuAndRun(() => onReferencePath?.(menu.entry.path, menu.entry.type as "file" | "directory"))}
                />
                {menu.entry.type === "directory" ? (
                  <>
                    <MenuAction label="新建文件" onClick={() => closeMenuAndRun(() => onCreateFile?.(menu.entry.path))} />
                    <MenuAction label="新建文件夹" onClick={() => closeMenuAndRun(() => onCreateDirectory?.(menu.entry.path))} />
                    <MenuAction label="上传" onClick={() => closeMenuAndRun(() => openUploadPicker(menu.entry.path))} />
                  </>
                ) : null}
                <MenuAction label="重命名" onClick={() => closeMenuAndRun(() => onRenameEntry?.(menu.entry.path, menu.entry.type as "file" | "directory"))} />
                <MenuAction icon={<Copy className="size-4" />} label="复制路径" onClick={() => closeMenuAndRun(() => onCopyPath?.(menu.entry.path))} />
                <div className="my-1 border-t" />
                <MenuAction
                  icon={<Trash2 className="size-4" />}
                  label="删除"
                  destructive
                  onClick={() => closeMenuAndRun(() => onDeleteEntry?.(menu.entry.path, menu.entry.type as "file" | "directory"))}
                />
              </div>
            ) : null}
          </div>
        </ScrollArea>
      </div>
    </section>
  )
}

function MenuAction({
  icon,
  label,
  destructive,
  onClick,
}: {
  icon?: ReactNode
  label: string
  destructive?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cn(
        "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-muted",
        destructive ? "text-destructive" : "",
      )}
      onClick={onClick}
    >
      {icon ?? <span className="size-4" />}
      <span>{label}</span>
    </button>
  )
}

function buildWorkspaceFileTree(entries: WorkspaceFileEntry[]): WorkspaceFileTreeNode[] {
  const nodes = new Map<string, WorkspaceFileTreeNode>()
  const roots: WorkspaceFileTreeNode[] = []

  for (const entry of entries) {
    nodes.set(entry.path, { entry, children: [] })
  }

  for (const entry of entries) {
    const node = nodes.get(entry.path)
    if (!node) {
      continue
    }
    const parentPath = getParentWorkspacePath(entry.path)
    const parent = parentPath ? nodes.get(parentPath) : undefined
    if (parent) {
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }

  sortWorkspaceFileTreeNodes(roots)
  return roots
}

function flattenVisibleWorkspaceFileTree(
  nodes: WorkspaceFileTreeNode[],
  expandedDirectories: Set<string>,
): WorkspaceFileEntry[] {
  const result: WorkspaceFileEntry[] = []

  function visit(node: WorkspaceFileTreeNode): void {
    result.push(node.entry)
    if (node.entry.type === "directory" && !expandedDirectories.has(node.entry.path)) {
      return
    }
    for (const child of node.children) {
      visit(child)
    }
  }

  for (const node of nodes) {
    visit(node)
  }

  return result
}

function getParentWorkspacePath(path: string): string | undefined {
  const index = path.lastIndexOf("/")
  if (index <= 0) {
    return undefined
  }
  return path.slice(0, index)
}

function sortWorkspaceFileTreeNodes(nodes: WorkspaceFileTreeNode[]): void {
  nodes.sort(compareWorkspaceFileTreeNode)
  for (const node of nodes) {
    sortWorkspaceFileTreeNodes(node.children)
  }
}

function compareWorkspaceFileTreeNode(left: WorkspaceFileTreeNode, right: WorkspaceFileTreeNode): number {
  const leftDirectory = left.entry.type === "directory"
  const rightDirectory = right.entry.type === "directory"
  if (leftDirectory !== rightDirectory) {
    return leftDirectory ? -1 : 1
  }
  return left.entry.name.localeCompare(right.entry.name)
}

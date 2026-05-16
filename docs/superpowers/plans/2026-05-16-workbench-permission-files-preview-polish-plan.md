# Workbench Permission Files Preview Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 Claude 绕过权限仍审批 Bash、workspace 新文件后文件树不刷新，以及预览 tab 缺少默认页和多预览切换的问题。

**Architecture:** agent-dialog 只修复 Claude Provider 的 tool permission adapter，让 `bypassPermissions` 在 SDK `canUseTool` 层直接放行。Web 侧新增纯函数聚合 control-plane preview 与 Run Profile runtime state，`RuntimePreviewPanel` 只负责展示目标、切换目标和刷新 iframe。文件刷新继续复用现有 files/changes API，通过统一刷新方法把 SSE 变更、turn 完成和手动刷新收敛到同一链路。

**Tech Stack:** TypeScript + Fastify + Claude Agent SDK + Vitest、React + TanStack Query + shadcn/ui + lucide-react、Java control-plane 现有 preview API。

---

日期：2026-05-16  
状态：已实施（2026-05-16）  
关联设计：

- `docs/superpowers/specs/2026-05-16-workbench-permission-files-preview-polish-design.md`

---

## 1. File Structure

### 1.1 agent-dialog Claude 权限

- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
  - 在 Claude `canUseTool` 回调内按当前 permission mode 做 provider 级自动放行。
  - 导出或间接测试 Bash/file change 分类行为。
- Test: `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`
  - 覆盖 `bypassPermissions + Bash` 自动 allow，不调用外部审批。
  - 覆盖 `acceptEdits + Bash` 仍调用外部审批。

### 1.2 Web 预览目标选择

- Create: `apps/web/src/components/preview/runtime-preview-targets.ts`
  - 定义 `RuntimePreviewTarget`。
  - 从 `ProjectPreviewView`、`RunProfileIndex`、`RunProfileRuntimeState` 计算可展示目标和默认目标。
- Test: `apps/web/src/components/preview/runtime-preview-targets.test.ts`
  - 覆盖主 Run Profile、多个运行目标、control-plane fallback 和空态。
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
  - 增加 preview target 列表、当前 target、切换按钮和 iframe reload key。
  - 未 ready 时展示默认页面。
- Test: `apps/web/src/components/preview/runtime-preview-panel.test.tsx`
  - 覆盖默认页面、打开预览 URL、切换目标、刷新 iframe。

### 1.3 Web 工作台联动

- Modify: `apps/web/src/pages/project-workspace-page.tsx`
  - 计算 preview targets 并传给 `RuntimePreviewPanel`。
  - 把预览刷新改为同时刷新 `previewQuery` 和 `runProfiles`。
  - 把 workspace 文件刷新收敛为 `refreshWorkspaceFacts()`。
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
  - 保持现有 query 返回结构，供页面统一调用 files/changes refetch；不新增 API。
- Test: 以 `runtime-preview-targets.test.ts` 和 `runtime-preview-panel.test.tsx` 覆盖核心行为，不新增大页面快照。

### 1.4 文档与索引

- Modify: `README.md`
  - 登记本设计和执行计划。

---

## 2. Implementation Tasks

### Task 1: Claude Provider 权限适配修复

**Files:**
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Test: `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts`

- [ ] **Step 1: 写 `bypassPermissions + Bash` 失败测试**

在 `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts` 中追加：

```ts
it("allows claude Bash tools without external approval in bypassPermissions mode", async () => {
  const approvals: string[] = [];
  const queryFactory: ClaudeQueryFactory = async function* (input) {
    const decision = input.requestApproval
      ? await input.requestApproval({
          title: "请求执行 Bash",
          kind: "command_execution",
          metadata: { toolName: "Bash", input: { command: "pwd" } },
        })
      : "denied";

    yield {
      type: "assistant",
      session_id: "claude_bypass_bash",
      message: {
        role: "assistant",
        content: [{ type: "text", text: decision === "approved" ? "bash allowed" : "bash denied" }],
      },
    } as never;
  };
  const provider = new ClaudeProvider({ queryFactory });

  const events = [];
  for await (const event of provider.run({
    messageId: "msg_bypass",
    runId: "run_bypass",
    sessionId: "adlg_bypass",
    text: "运行 pwd",
    workspacePath: "/tmp/project",
    permissionMode: "bypassPermissions",
    requestApproval: async (approval) => {
      approvals.push(approval.title);
      return "denied";
    },
  })) {
    events.push(event);
  }

  expect(approvals).toEqual([]);
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "assistant.message",
      payload: expect.objectContaining({ text: "bash allowed" }),
    }),
  );
});
```

- [ ] **Step 2: 运行测试并确认失败**

Run:

```bash
pnpm --dir apps/agent-dialog test -- claude-provider-contract
```

Expected: FAIL，原因是 `approvals` 被调用，或 assistant 文本为 `bash denied`。

- [ ] **Step 3: 实现 provider 级审批裁决**

在 `apps/agent-dialog/src/providers/claude-provider.ts` 中修改 `ClaudeQueryFactory` 类型，给 `requestApproval` 包装当前 permission mode：

```ts
export type ClaudeQueryFactory = (input: {
  prompt: string;
  cwd: string;
  model?: string;
  abortController: AbortController;
  permissionMode: PermissionMode;
  resumeSessionId?: string | null;
  requestApproval?: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>;
}) => AsyncIterable<SDKMessage>;
```

在 `createQuery()` 中替换传入 queryFactory 和 SDK 的回调：

```ts
const requestApproval = input.requestApproval
  ? createClaudeApprovalAdapter(permissionMode, input.requestApproval)
  : undefined;
```

queryFactory 分支：

```ts
requestApproval
```

SDK 分支：

```ts
canUseTool: requestApproval ? createClaudeCanUseToolCallback(requestApproval) : undefined,
```

在文件底部新增：

```ts
function createClaudeApprovalAdapter(
  permissionMode: PermissionMode,
  requestApproval: (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision>
): (input: ProviderApprovalRequest) => Promise<ProviderApprovalDecision> {
  return async (approval) => {
    if (shouldAutoApproveClaudeTool(permissionMode, approval)) {
      return "approved";
    }
    return requestApproval(approval);
  };
}

function shouldAutoApproveClaudeTool(permissionMode: PermissionMode, approval: ProviderApprovalRequest): boolean {
  if (permissionMode === "bypassPermissions") {
    return true;
  }
  if (permissionMode === "acceptEdits") {
    return approval.kind === "file_change";
  }
  return false;
}
```

- [ ] **Step 4: 运行测试并确认通过**

Run:

```bash
pnpm --dir apps/agent-dialog test -- claude-provider-contract
```

Expected: PASS。

- [ ] **Step 5: 补 `acceptEdits + Bash` 回归测试**

同一测试文件追加：

```ts
it("still asks external approval for claude Bash tools in acceptEdits mode", async () => {
  const approvals: string[] = [];
  const queryFactory: ClaudeQueryFactory = async function* (input) {
    const decision = input.requestApproval
      ? await input.requestApproval({
          title: "请求执行 Bash",
          kind: "command_execution",
          metadata: { toolName: "Bash", input: { command: "pwd" } },
        })
      : "denied";

    yield {
      type: "assistant",
      session_id: "claude_accept_bash",
      message: {
        role: "assistant",
        content: [{ type: "text", text: decision === "approved" ? "bash allowed" : "bash denied" }],
      },
    } as never;
  };
  const provider = new ClaudeProvider({ queryFactory });

  for await (const _event of provider.run({
    messageId: "msg_accept",
    runId: "run_accept",
    sessionId: "adlg_accept",
    text: "运行 pwd",
    workspacePath: "/tmp/project",
    permissionMode: "acceptEdits",
    requestApproval: async (approval) => {
      approvals.push(approval.title);
      return "approved";
    },
  })) {
    // drain
  }

  expect(approvals).toEqual(["请求执行 Bash"]);
});
```

- [ ] **Step 6: 再次运行测试**

Run:

```bash
pnpm --dir apps/agent-dialog test -- claude-provider-contract
```

Expected: PASS。

### Task 2: 新增 Runtime Preview Target 纯函数

**Files:**
- Create: `apps/web/src/components/preview/runtime-preview-targets.ts`
- Test: `apps/web/src/components/preview/runtime-preview-targets.test.ts`

- [ ] **Step 1: 写目标选择失败测试**

Create `apps/web/src/components/preview/runtime-preview-targets.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { buildRuntimePreviewTargets } from "./runtime-preview-targets"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"
import type { RunProfileIndex, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

describe("buildRuntimePreviewTargets", () => {
  it("prefers running primary run profile preview over control-plane preview", () => {
    const projectPreview: ProjectPreviewView = {
      status: "ready",
      port: 4173,
      url: "http://127.0.0.1:4173/",
      source: "configured",
      checkedAt: "2026-05-16T00:00:00.000Z",
      message: null,
    }
    const index: RunProfileIndex = {
      schemaVersion: 1,
      generatedBy: "workspace-preview",
      updatedAt: "2026-05-16T00:00:00.000Z",
      profiles: [
        {
          profileId: "docs",
          name: "Docs",
          type: "docs",
          cwd: "docs",
          primaryPreview: false,
          ports: [{ containerPort: 6006, protocol: "http", preview: true, path: "/" }],
          startCommand: "pnpm storybook",
          runMode: "manual",
        },
        {
          profileId: "web",
          name: "Web 前端",
          type: "frontend",
          cwd: "apps/web",
          primaryPreview: true,
          ports: [{ containerPort: 3000, protocol: "http", preview: true, path: "/" }],
          startCommand: "pnpm dev",
          runMode: "manual",
        },
      ],
    }
    const runtimeState: RunProfileRuntimeState = {
      schemaVersion: 1,
      updatedAt: "2026-05-16T00:00:00.000Z",
      profiles: {
        docs: { profileId: "docs", status: "running", updatedAt: "2026-05-16T00:00:00.000Z", url: "http://127.0.0.1:6006/" },
        web: { profileId: "web", status: "running", updatedAt: "2026-05-16T00:00:00.000Z", url: "http://127.0.0.1:3000/" },
      },
    }

    const result = buildRuntimePreviewTargets({ projectPreview, index, runtimeState })

    expect(result.selected?.id).toBe("run-profile:web")
    expect(result.targets.map((target) => target.id)).toEqual([
      "run-profile:web",
      "run-profile:docs",
      "control-plane:preview",
    ])
  })

  it("falls back to control-plane preview when no run profile is running", () => {
    const result = buildRuntimePreviewTargets({
      projectPreview: {
        status: "ready",
        port: 4173,
        url: "http://127.0.0.1:4173/",
        source: "configured",
        checkedAt: "2026-05-16T00:00:00.000Z",
        message: null,
      },
      index: undefined,
      runtimeState: undefined,
    })

    expect(result.selected?.id).toBe("control-plane:preview")
    expect(result.selected?.url).toBe("http://127.0.0.1:4173/")
  })
})
```

- [ ] **Step 2: 运行测试并确认失败**

Run:

```bash
pnpm --dir apps/web test -- runtime-preview-targets
```

Expected: FAIL，提示模块不存在。

- [ ] **Step 3: 实现目标聚合函数**

Create `apps/web/src/components/preview/runtime-preview-targets.ts`:

```ts
import type { RunProfileIndex, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"
import type { ProjectPreviewView } from "@/lib/api/control-plane-client"

export interface RuntimePreviewTarget {
  id: string
  label: string
  url: string
  source: "run_profile" | "control_plane"
  primary: boolean
  status: "ready" | "starting" | "failed" | "not_configured"
}

export interface RuntimePreviewTargetResult {
  targets: RuntimePreviewTarget[]
  selected: RuntimePreviewTarget | null
  status: RuntimePreviewTarget["status"]
  message?: string | null
}

export function buildRuntimePreviewTargets(input: {
  projectPreview?: ProjectPreviewView
  index?: RunProfileIndex
  runtimeState?: RunProfileRuntimeState
}): RuntimePreviewTargetResult {
  const runProfileTargets = (input.index?.profiles ?? [])
    .filter((profile) => profile.ports?.some((port) => port.preview))
    .map((profile): RuntimePreviewTarget | null => {
      const state = input.runtimeState?.profiles[profile.profileId]
      if (state?.status !== "running" || !state.url) {
        return null
      }
      return {
        id: `run-profile:${profile.profileId}`,
        label: profile.name,
        url: state.url,
        source: "run_profile",
        primary: profile.primaryPreview === true,
        status: "ready",
      }
    })
    .filter((target): target is RuntimePreviewTarget => target !== null)
    .sort((left, right) => Number(right.primary) - Number(left.primary))

  const controlPlaneTarget =
    input.projectPreview?.status === "ready" && input.projectPreview.url
      ? [{
          id: "control-plane:preview",
          label: "默认预览",
          url: input.projectPreview.url,
          source: "control_plane" as const,
          primary: false,
          status: "ready" as const,
        }]
      : []

  const targets = [...runProfileTargets, ...controlPlaneTarget]
  const selected = targets[0] ?? null
  return {
    targets,
    selected,
    status: selected?.status ?? toPreviewStatus(input.projectPreview?.status),
    message: input.projectPreview?.message ?? null,
  }
}

function toPreviewStatus(status: ProjectPreviewView["status"] | undefined): RuntimePreviewTarget["status"] {
  if (status === "ready" || status === "starting" || status === "failed") {
    return status
  }
  return "not_configured"
}
```

- [ ] **Step 4: 运行测试并确认通过**

Run:

```bash
pnpm --dir apps/web test -- runtime-preview-targets
```

Expected: PASS。

### Task 3: RuntimePreviewPanel 支持默认页、切换和 iframe 刷新

**Files:**
- Modify: `apps/web/src/components/preview/runtime-preview-panel.tsx`
- Test: `apps/web/src/components/preview/runtime-preview-panel.test.tsx`

- [ ] **Step 1: 写组件行为测试**

Create `apps/web/src/components/preview/runtime-preview-panel.test.tsx`:

```tsx
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { RuntimePreviewPanel } from "./runtime-preview-panel"

describe("RuntimePreviewPanel", () => {
  it("shows default preview page when no target is ready", () => {
    render(<RuntimePreviewPanel loading={false} onRefresh={() => {}} previewTargets={[]} />)

    expect(screen.getByText("预览暂未启动")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "刷新预览" })).toBeInTheDocument()
  })

  it("renders selected preview target and switches between targets", () => {
    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={() => {}}
        previewTargets={[
          { id: "run-profile:web", label: "Web 前端", url: "http://127.0.0.1:3000/", source: "run_profile", primary: true, status: "ready" },
          { id: "run-profile:docs", label: "Docs", url: "http://127.0.0.1:6006/", source: "run_profile", primary: false, status: "ready" },
        ]}
      />,
    )

    expect(screen.getByText("http://127.0.0.1:3000/")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "切换预览" }))
    expect(screen.getByText("http://127.0.0.1:6006/")).toBeInTheDocument()
  })

  it("calls refresh handler from toolbar", () => {
    const onRefresh = vi.fn()
    render(
      <RuntimePreviewPanel
        loading={false}
        onRefresh={onRefresh}
        previewTargets={[
          { id: "run-profile:web", label: "Web 前端", url: "http://127.0.0.1:3000/", source: "run_profile", primary: true, status: "ready" },
        ]}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "刷新预览" }))
    expect(onRefresh).toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: 运行测试并确认失败**

Run:

```bash
pnpm --dir apps/web test -- runtime-preview-panel
```

Expected: FAIL，`previewTargets` prop 不存在或文本不存在。

- [ ] **Step 3: 修改 props 与内部选中状态**

在 `RuntimePreviewPanelProps` 中新增：

```ts
import { useState } from "react"
import type { RuntimePreviewTarget } from "./runtime-preview-targets"

previewTargets?: RuntimePreviewTarget[]
```

组件内新增：

```ts
const [selectedPreviewTargetId, setSelectedPreviewTargetId] = useState<string | null>(null)
const [iframeReloadKey, setIframeReloadKey] = useState(0)
const runtimePreviewTargets = previewTargets && previewTargets.length > 0
  ? previewTargets
  : legacyPreviewTarget(preview)
const selectedPreviewTarget =
  runtimePreviewTargets.find((target) => target.id === selectedPreviewTargetId) ??
  runtimePreviewTargets[0] ??
  null
const ready = !!selectedPreviewTarget?.url
```

新增 legacy helper，保持旧调用兼容：

```ts
function legacyPreviewTarget(preview?: ProjectPreviewView): RuntimePreviewTarget[] {
  if (preview?.status !== "ready" || !preview.url) {
    return []
  }
  return [{
    id: "control-plane:preview",
    label: "默认预览",
    url: preview.url,
    source: "control_plane",
    primary: false,
    status: "ready",
  }]
}
```

- [ ] **Step 4: 修改 toolbar 刷新和切换 UI**

把刷新按钮 `onClick={onRefresh}` 改为：

```tsx
onClick={() => {
  setIframeReloadKey((value) => value + 1)
  onRefresh()
}}
```

在“打开预览”按钮前增加多目标切换。第一版用现有 `Button` 循环切换到下一个目标，保持 MVP 小闭环：

```tsx
{runtimePreviewTargets.length > 1 ? (
  <Button
    type="button"
    size="sm"
    variant="outline"
    aria-label="切换预览"
    onClick={() => {
      const index = runtimePreviewTargets.findIndex((target) => target.id === selectedPreviewTarget?.id)
      const next = runtimePreviewTargets[(index + 1) % runtimePreviewTargets.length]
      setSelectedPreviewTargetId(next.id)
      setIframeReloadKey((value) => value + 1)
    }}
  >
    <MonitorPlay data-icon="inline-start" />
    切换预览
  </Button>
) : null}
```

iframe 使用：

```tsx
<iframe
  key={`${selectedPreviewTarget.id}:${iframeReloadKey}`}
  title="runtime-preview"
  src={selectedPreviewTarget.url}
  className="min-h-0 flex-1 bg-black"
  referrerPolicy="no-referrer"
  sandbox="allow-scripts allow-same-origin allow-forms allow-downloads"
/>
```

- [ ] **Step 5: 修改默认空态文案**

未 ready 时文案使用：

```tsx
<div className="font-medium">预览暂未启动</div>
<p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
  {preview?.message ?? "启动 Run Profile 后这里会自动展示默认预览；也可以打开预览设置生成运行配置。"}
</p>
```

- [ ] **Step 6: 运行测试并确认通过**

Run:

```bash
pnpm --dir apps/web test -- runtime-preview-panel
```

Expected: PASS，点击“切换预览”后 URL 从 `http://127.0.0.1:3000/` 变为 `http://127.0.0.1:6006/`。

### Task 4: ProjectWorkspacePage 接入 preview target 与统一刷新

**Files:**
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

- [ ] **Step 1: 导入 preview target 纯函数**

在 `project-workspace-page.tsx` 导入：

```ts
import { buildRuntimePreviewTargets } from "@/components/preview/runtime-preview-targets"
```

- [ ] **Step 2: 计算 preview target**

在组件内 `runProfiles` 之后增加：

```ts
const runtimePreviewTargets = useMemo(
  () =>
    buildRuntimePreviewTargets({
      projectPreview: previewQuery.data,
      index: runProfiles.index,
      runtimeState: runProfiles.runtimeState,
    }),
  [previewQuery.data, runProfiles.index, runProfiles.runtimeState],
)
```

- [ ] **Step 3: 增加统一刷新方法**

新增：

```ts
const refreshWorkspaceFacts = useCallback(async () => {
  await Promise.all([refetchWorkspaceFiles(), refetchWorkspaceChanges()])
}, [refetchWorkspaceChanges, refetchWorkspaceFiles])

const refreshPreviewFacts = useCallback(async () => {
  await Promise.all([previewQuery.refetch(), runProfiles.refetch()])
}, [previewQuery, runProfiles])
```

如果 `runProfiles` 对象导致依赖不稳定，则先解构：

```ts
const refetchRunProfiles = runProfiles.refetch
const refreshPreviewFacts = useCallback(async () => {
  await Promise.all([previewQuery.refetch(), refetchRunProfiles()])
}, [previewQuery, refetchRunProfiles])
```

- [ ] **Step 4: 替换文件变更 effect**

把现有：

```ts
void refetchWorkspaceFiles()
void refetchWorkspaceChanges()
```

替换为：

```ts
void refreshWorkspaceFacts()
```

依赖同步替换为 `refreshWorkspaceFacts`。

- [ ] **Step 5: RuntimePreviewPanel 传入新 props**

两处 `RuntimePreviewPanel` 都增加：

```tsx
previewTargets={runtimePreviewTargets.targets}
onRefresh={() => void refreshPreviewFacts()}
```

保留 `preview={previewQuery.data}` 作为空态 message 和旧 fallback。

- [ ] **Step 6: 类型检查**

Run:

```bash
pnpm --dir apps/web typecheck
```

Expected: PASS。

### Task 5: README 登记与回归验证

**Files:**
- Modify: `README.md`

- [ ] **Step 1: 登记新增设计和计划**

在 README 当前内容列表中追加：

```markdown
- `docs/superpowers/specs/2026-05-16-workbench-permission-files-preview-polish-design.md`：工作台权限、文件刷新与预览默认态修复设计，定义 Claude bypass、文件树刷新和多预览切换边界。
- `docs/superpowers/plans/2026-05-16-workbench-permission-files-preview-polish-plan.md`：工作台权限、文件刷新与预览默认态修复实施计划。
```

- [ ] **Step 2: 运行 agent-dialog 回归**

Run:

```bash
pnpm --dir apps/agent-dialog test -- claude-provider-contract
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS。

- [ ] **Step 3: 运行 Web 回归**

Run:

```bash
pnpm --dir apps/web test -- runtime-preview
pnpm --dir apps/web typecheck
```

Expected: PASS。

- [ ] **Step 4: 完整构建**

Run:

```bash
pnpm --dir apps/web build
```

Expected: PASS。

---

## 3. Self-Review

1. Spec coverage: 覆盖 Claude bypass、文件刷新、默认预览页、默认 Run Profile、多预览切换、iframe 刷新和 README 登记。
2. Placeholder scan: 没有占位词、延后实现描述或模糊步骤。
3. Type consistency: `RuntimePreviewTarget`、`RunProfileIndex`、`RunProfileRuntimeState`、`ProjectPreviewView` 命名与现有 API 类型一致。
4. Scope check: 没有新增 control-plane 命令执行和 agent-dialog Run Profile 扫描能力，仍是 MVP 体验修复。

## 4. Implementation Notes

- Claude `bypassPermissions` 现在会在 provider adapter 层直接批准 tool 审批请求；`acceptEdits` 仍只自动批准文件变更，Bash/command 继续走外部审批。
- Web 预览目标由 `runtime-preview-targets.ts` 聚合 control-plane preview 和 Run Profile runtime state；primary Run Profile 优先成为默认预览。
- `RuntimePreviewPanel` 在未启动时展示默认空态，运行后显示默认目标；存在多个目标时提供“切换预览”，刷新按钮会同时触发数据 refetch 与 iframe reload。
- `ProjectWorkspacePage` 将 workspace 文件刷新收敛为 `refreshWorkspaceFacts()`，并将预览刷新收敛为 `refreshPreviewFacts()`。

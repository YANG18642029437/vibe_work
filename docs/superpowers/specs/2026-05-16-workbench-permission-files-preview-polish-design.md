# 工作台权限、文件刷新与预览默认态修复设计

日期：2026-05-16  
状态：待实施  
关联模块：`apps/agent-dialog`、`apps/web`  
关联文档：

- `docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-workspace-observability-design.md`
- `docs/superpowers/specs/2026-05-15-workspace-preview-skill-and-settings-design.md`
- `docs/protocols/workspace-observability.md`
- `docs/protocols/workspace-preview.md`

---

## 1. 背景

当前工作台已有权限模式、workspace 文件观测和 Run Profile 预览设置页，但三处体验没有闭环：

1. Claude 模式下切换到 `bypassPermissions` 后，Bash 命令仍可能进入审批。
2. Agent 在 workspace 创建新文件后，中栏文件树没有稳定刷新。
3. 右侧预览页只有 control-plane 的单一 preview URL；未启动时缺少默认页面，Run Profile 启动后也不会优先展示默认预览。

这些问题都发生在现有 MVP 边界内，不需要引入新的 control-plane 代理能力，也不需要扩大到完整 PaaS 或复杂权限系统。

## 2. 目标

1. Claude Provider 在 `bypassPermissions` 下自动放行 Bash/命令工具，不再向 Web 发起审批。
2. 保持 `default`、`acceptEdits`、`plan`、`bypassPermissions` 四种模式的 yepanywhere 语义一致。
3. Web 在收到文件变更、turn 完成或刷新 changed files 后，稳定刷新文件树。
4. 预览 tab 未启动时展示可操作的默认页面。
5. 预览 tab 启动后优先展示 Run Profile 的默认预览；没有默认预览时展示第一个可预览运行目标。
6. 多个可预览目标存在时，在“打开预览”前提供切换预览按钮。
7. 预览区域提供 iframe 级刷新按钮，不只刷新 control-plane preview 查询。

## 3. 非目标

1. 不新增 RBAC、多租户、项目 ACL 或团队审批。
2. 不让 control-plane 执行 workspace 命令、读取日志或扫描 Run Profile。
3. 不实现自动发现所有本地端口；第一版只消费已有 control-plane preview 与 Run Profile runtime state。
4. 不改变 Codex app-server 的权限策略，只修复 Claude SDK 接入层和 Web 展示联动。
5. 不重构三栏工作台布局或引入新的 UI 框架。

## 4. 根因与设计

### 4.1 Claude `bypassPermissions` 仍审批 Bash

`DialogProcess.shouldAutoApprove()` 已经把 `bypassPermissions` 视为自动通过，但 Claude Provider 会把 `canUseTool` 回调交给 Claude SDK。Claude SDK 发起 `can_use_tool` 控制请求时，当前回调总是调用 agent-dialog 的审批链路，因此命令类工具仍可能被包装成审批请求。

修复方式是在 Claude Provider 内增加 provider 级审批裁决：

```text
Claude SDK canUseTool
  -> classify tool kind
  -> if permissionMode == bypassPermissions: allow
  -> else: requestApproval(...)
```

`acceptEdits` 继续只自动放行文件编辑类工具；Bash 命令仍需审批。`plan` 继续只允许计划文件写入自动放行，其它修改或命令需要审批。`default` 继续偏保守。

### 4.2 文件树不刷新

当前 Web 文件树刷新主要依赖 `runtimeState.changedFiles` 的同步 key。若新文件只在 turn 边界 snapshot、workspace changes 查询或 provider 非实时事件中出现，文件树可能不会及时刷新。

修复方式是把“文件事实刷新”收敛到一个 Web 方法：

```text
workspace event / changed files refetch / turn completed / manual refresh
  -> refreshWorkspaceFacts()
    -> filesQuery.refetch()
    -> changesQuery.refetch()
```

第一版继续复用现有 `GET /workspace/files` 与 `GET /workspace/changes`，不新增 API。为避免高频刷新，Web 对 SSE 触发保留现有 change key 去重。

### 4.3 预览默认页与多目标切换

当前 `RuntimePreviewPanel` 只消费 `ProjectPreviewView`，无法知道 Run Profile 中哪个目标是主预览，也无法切换多个运行目标。

修复方式是在 Web 聚合一个轻量 `RuntimePreviewTarget`：

```ts
interface RuntimePreviewTarget {
  id: string
  label: string
  url: string
  source: "run_profile" | "control_plane"
  primary: boolean
  status: "ready" | "starting" | "failed" | "not_configured"
}
```

目标选择优先级：

1. `primaryPreview=true` 且 runtime state `status=running` 且有 `url` 的 Run Profile。
2. 第一个 `ports.preview=true`、runtime state `status=running` 且有 `url` 的 Run Profile。
3. control-plane `/projects/{projectId}/preview` 返回的 ready URL。
4. 默认空态页面。

当可选目标超过一个时，预览工具栏展示“切换预览”按钮；用户选择后 iframe 切换 URL。刷新按钮分两类：查询刷新继续调用 `previewQuery.refetch()` 和 `runProfiles.refetch()`，iframe 刷新通过更新 iframe key 重新加载当前 URL。

## 5. 测试策略

1. `apps/agent-dialog/tests/providers/claude-provider-contract.test.ts` 增加 `bypassPermissions + Bash` 自动放行测试。
2. `apps/web/src/components/preview/runtime-preview-panel.test.tsx` 增加默认页、默认 Run Profile、多个预览切换和 iframe 刷新测试。
3. `apps/web/src/pages/project-workspace-page.test.tsx` 或更小的工具函数测试覆盖 preview target 选择优先级。
4. 若页面级测试成本过高，抽出 `runtime-preview-targets.ts` 纯函数并测试。
5. 回归运行 `pnpm --dir apps/agent-dialog test -- claude-provider`、`pnpm --dir apps/web test -- runtime-preview`、`pnpm --dir apps/web typecheck`。

## 6. 验收标准

1. Claude 选择 `bypassPermissions` 后执行 Bash 不出现审批卡片。
2. Claude 选择 `acceptEdits` 后执行 Bash 仍可能审批，文件编辑可自动通过。
3. Agent 创建新文件后，中栏文件树自动出现该文件；手动刷新也能拉到最新状态。
4. 未启动预览时右侧显示默认页面和进入预览设置的操作入口。
5. 启动主 Run Profile 后，右侧预览 tab 自动展示该 URL。
6. 多个运行中预览目标存在时，可在“打开预览”前切换目标。
7. 预览刷新按钮能重新加载 iframe，不要求重启服务。

## 7. 自审记录

1. 无占位词或未完成需求。
2. 设计没有新增 control-plane 命令执行能力，符合 runtime 边界。
3. 权限模式语义与现有 yepanywhere 对齐设计一致。
4. 预览目标聚合只在 Web 侧完成，避免扩大 agent-dialog API 范围。

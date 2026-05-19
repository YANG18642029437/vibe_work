# Workspace Git Governance After AI Run 设计

日期：2026-05-19
状态：已实施
关联模块：`apps/agent-dialog`、`apps/web`、`skills/vibe-work-git-governance`

## 背景

当前工作空间 Git 管理主要依赖 `vibe-work-git-governance` Skill 和版本控制页入口。实际使用中，AI 在完成代码、文档或配置修改后可能忽略该 Skill，导致 workspace 长时间停留在 dirty 状态，后续任务无法可靠区分用户修改和 AI 修改。

## 目标

1. 每次普通 AI run 结束后，由 `agent-dialog` 强制检查 workspace Git 状态。
2. 只有当前 session 已安装 `vibe-work-git-governance` Skill 时才执行检查和自动排队；未安装时跳过。
3. 如果发现 Git 变更，自动在同一会话排队一条 Git 治理任务，要求使用 `$vibe-work-git-governance` 完成 status、diff、验证、commit 和可用时 push。
4. Git 治理任务本身不再次触发 Git 治理，避免无限循环。
5. Git 不可用、workspace 不是 repo、status 检查失败时不阻塞会话，但要用事件或任务内容暴露原因。
6. Web 不直接执行 commit/push，只展示运行状态和消费现有消息流。

## 非目标

1. 不在 Web 实现复杂 Git 客户端。
2. 不让后端直接自动 commit/push。
3. 不强制提交用户明确不想提交的无关修改；治理任务必须检查 diff 并只提交可确认属于本次任务的文件。
4. 不改变 `vibe-work-git-governance` 的人工安全规则。

## 设计

`DialogProcess` 在普通 provider run 完成、变更快照刷新后先读取本 session 的 Skill registry。若未安装 `vibe-work-git-governance`，直接发出 `gitGovernance.status=skipped` 并结束。若已安装，再调用 Git status。若 `git.available=true` 且存在变更文件，则自动排队一条内部消息。该消息带 `isGitGovernance=true` 标记，并使用固定提示词：

```text
请使用 $vibe-work-git-governance 处理本轮 AI 会话结束后的 workspace Git 状态。
必须检查 git status 和 diff，排除运行态、密钥、依赖和构建产物，只提交可确认属于本次任务的变更；如果远程可用且权限允许，请 push。
如果无法提交或 push，请说明具体原因。
```

排队方式复用现有 `MessageQueue` 和 provider 链，确保 Git 治理和用户后续消息按顺序执行。为了避免循环，`isGitGovernance=true` 的 run 完成后不再触发治理检查。

Git 状态检查复用 `getWorkspaceGitStatus`。如果 workspace 不是 Git repo，第一版不自动 `git init`；治理任务会通过 Skill 流程处理初始化。若 status API 返回非 repo 或 git 缺失，agent-dialog 发出 `status` 事件，payload 包含 `gitGovernance` 的 `skipped` 原因，方便 Web 或日志解释。

## 验收

1. `DialogProcess` 测试覆盖普通 run 后存在 Git 变更会自动排队 Git 治理任务。
2. 测试覆盖 Git 治理 run 完成后不再次排 Git 治理任务。
3. 测试覆盖无 Git 变更时不会排队。
4. agent-dialog typecheck 和相关测试通过。

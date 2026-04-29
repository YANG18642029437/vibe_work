# 主监督 Agent 与交付治理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立 `vibe_work` 的主监督 Agent、定时推进、文档闭环和验证留痕机制。

**Architecture:** 使用 Codex heartbeat automation 作为主监督 Agent 的持续唤醒机制；项目内用 `docs/superpowers/specs/`、`docs/superpowers/plans/`、`docs/summaries/` 和 `docs/handover/` 承载设计、执行、总结和接手状态。实现任务仍保持 K8s Sandbox MVP 小闭环，由主监督 Agent 拆分并复核子智能体工作；每个阶段完成后必须 commit 并 push 当前分支。

**Tech Stack:** Codex app heartbeat automation、Markdown 文档、pnpm、Go SDK、Docker、Kubernetes。

---

### Task 1: 创建主监督 Agent 心跳

**Files:**
- Modify: Codex app automation registry
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Modify: `docs/summaries/2026-04-28-agent-supervision-governance-summary.md`

- [x] **Step 1: 创建 heartbeat automation**

创建名为 `vibe_work 主监督 Agent 持续推进` 的 heartbeat automation，频率为每 1 分钟一次，目标为当前线程。

预期结果：

```text
automationId=vibe-work-agent
status=ACTIVE
```

- [x] **Step 2: 在接手文档中登记 automation**

在 `docs/handover/2026-04-28-coze-mvp-active-context.md` 中记录 automation ID、触发频率和每次唤醒的职责。

- [x] **Step 3: 在总结文档中记录设置结果**

在 `docs/summaries/2026-04-28-agent-supervision-governance-summary.md` 中记录 automation 创建结果。

### Task 2: 建立需求文档闭环

**Files:**
- Create: `docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
- Create: `docs/superpowers/plans/2026-04-28-agent-supervision-governance.md`
- Create: `docs/summaries/README.md`
- Create: `docs/summaries/2026-04-28-agent-supervision-governance-summary.md`
- Modify: `README.md`

- [x] **Step 1: 写设计文档**

设计文档必须覆盖背景、目标、非目标、主监督 Agent、子智能体、文档链路、执行流程、测试要求和成功标准。

- [x] **Step 2: 写执行 plan**

执行 plan 必须列出自动化设置、文档闭环、索引更新和验证动作。

- [x] **Step 3: 写总结文档**

总结文档必须包含本轮目标、完成内容、修改文件、验证命令、结果、未完成事项和下一步。

- [x] **Step 4: 更新 README**

在 `README.md` 中登记新的设计文档、执行 plan 和总结目录，确保后续会话能从项目入口找到它们。

### Task 3: 验证与留痕

**Files:**
- Modify: `docs/summaries/2026-04-28-agent-supervision-governance-summary.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`

- [x] **Step 1: 运行 TypeScript 构建验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane build
```

Expected:

```text
exit code 0
```

- [x] **Step 2: 运行 runtime-agent Go 测试**

Run:

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected:

```text
exit code 0
```

- [x] **Step 3: 记录验证结果**

把实际命令、退出码和关键输出写入总结文档与 handover 文档。

- [x] **Step 4: 检查 git 状态**

Run:

```bash
git status --short -uall
```

Expected:

```text
只包含本轮文档变更
```

### Task 4: 阶段提交与推送

**Files:**
- Stage: 本轮治理文档相关变更
- Commit: 本轮治理机制设置
- Push: `origin/codex/coze-mvp-foundation`

- [x] **Step 1: 暂存本阶段文件**

Run:

```bash
git add AGENTS.md README.md docs/handover/2026-04-28-coze-mvp-active-context.md docs/handover/README.md docs/summaries/2026-04-28-agent-supervision-governance-summary.md docs/summaries/README.md docs/superpowers/plans/2026-04-28-agent-supervision-governance.md docs/superpowers/plans/README.md docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md
```

Expected:

```text
本阶段文件进入 staged 状态
```

- [x] **Step 2: 创建阶段提交**

Run:

```bash
git commit -m "docs: add agent supervision governance"
```

Expected:

```text
生成包含本阶段治理文档的 commit
```

- [x] **Step 3: 推送当前分支**

Run:

```bash
git push origin codex/coze-mvp-foundation
```

Expected:

```text
远端分支 origin/codex/coze-mvp-foundation 更新成功
```

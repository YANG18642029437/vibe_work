# Coze 风格目标路线图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 Coze Code 首页体验转化为 `vibe_work` 后续阶段路线，并确定下一阶段优先做项目/任务账本 API。

**Architecture:** 先用 Browser Use 观察 Coze 首页，再把可见体验拆成 `vibe_work` 的可验证后端阶段。路线图文档只定义方向，不直接引入复杂 UI、多租户或云部署平台。

**Tech Stack:** Browser Use、Markdown、现有 docs 体系、pnpm、Go 测试。

---

### Task 1: 观察 Coze 首页

**Files:**
- Create: `docs/research/2026-04-28-coze-code-home-observation.md`

- [x] **Step 1: 使用 Browser Use 打开 Coze**

Run:

```text
open https://code.coze.cn/home
```

Observed:

```text
扣子编程，你的 AI 开发伙伴已就位
```

- [x] **Step 2: 记录可见导航和主工作区**

记录左侧项目、集成、资源库、任务中心、API & SDK、评测管理，以及中间自然语言输入、应用类型 tabs、技能、自动模式和模板案例。

### Task 2: 写路线图设计

**Files:**
- Create: `docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`

- [x] **Step 1: 明确最终最小目标**

目标必须包含自然语言需求、项目/任务、执行计划、sandbox 执行、日志、测试、预览、总结、commit、push 和最终验收。

- [x] **Step 2: 拆分阶段**

阶段顺序：

```text
执行层闭环
项目/任务账本 API
任务执行编排
预览服务闭环
最小工作台 UI
模板与案例
```

### Task 3: 更新索引和总结

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-coze-style-roadmap-summary.md`

- [x] **Step 1: 更新 README 与索引**

把 research、spec、plan、summary 登记到对应入口。

- [x] **Step 2: 写 summary**

记录 Coze 观察结果、路线图阶段、验证命令和下一阶段选择。

- [x] **Step 3: 更新 handover**

记录下一阶段为项目/任务账本 API。

### Task 4: 验证、提交、推送

**Files:**
- Stage: 本阶段文档变更

- [x] **Step 1: 运行轻量验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected:

```text
all commands exit code 0
```

- [x] **Step 2: 提交并推送**

Run:

```bash
git add README.md docs/research/2026-04-28-coze-code-home-observation.md docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md docs/superpowers/plans/2026-04-28-coze-style-roadmap.md docs/superpowers/plans/README.md docs/summaries/README.md docs/summaries/2026-04-28-coze-style-roadmap-summary.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "docs: define coze-style roadmap"
git push origin codex/coze-mvp-foundation
```

Expected:

```text
commit and push succeed
```

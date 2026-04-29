# 用户交互前后端产品范围 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 `vibe_work` 的最终目标明确扩展为 Coze Code 风格的用户交互前后端产品，而不是只做 Runtime Agent、control-plane API 或 K8s Sandbox。

**Architecture:** 本阶段不改业务代码，只更新治理文档、路线图、自动化 prompt 和交接记录。后续实现阶段以 `apps/web/` 前端工作台为用户入口，通过现有 control-plane Project / Task / Task run / Task logs API 接入执行层。

**Tech Stack:** Markdown 文档、Codex heartbeat automation、现有 TypeScript control-plane、Go runtime-agent。

---

## File Structure

- Modify: `AGENTS.md`，写入用户交互前后端产品范围和 `apps/web/` 目录约定。
- Modify: `README.md`，更新项目定位、当前目标、文档索引和当前状态。
- Modify: `docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`，把路线图从“后端优先再 UI”改为前后端与执行层共同推进。
- Create: `docs/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`，记录本次范围设计。
- Create: `docs/superpowers/plans/2026-04-28-user-facing-product-scope.md`，记录本执行计划。
- Modify: `docs/superpowers/plans/README.md`，登记本计划。
- Create: `docs/summaries/2026-04-28-user-facing-product-scope-summary.md`，记录结果和验证。
- Modify: `docs/summaries/README.md`，登记本总结。
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`，更新目标、已完成事项、最近验证和下一步。
- Update automation: `vibe-work-agent` heartbeat prompt，写入前后端产品范围和页面验证要求。

### Task 1: 更新主监督 Agent 自动化 prompt

- [x] **Step 1: 查看当前自动化配置**

Run:

```bash
cat /Users/yangyongxiang/.codex/automations/vibe-work-agent/automation.toml
```

Expected: 能看到 `kind = "heartbeat"`、`rrule = "FREQ=MINUTELY;INTERVAL=1"` 和旧 prompt。

- [x] **Step 2: 更新自动化 prompt**

Action: 使用 Codex app `automation_update` 更新 `vibe-work-agent`，保持 `kind=heartbeat`、`status=ACTIVE`、每 1 分钟触发，并把目标改为“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”。

Expected: 工具返回 `Updated automation in the app`。

### Task 2: 固化项目范围文档

- [x] **Step 1: 更新 AGENTS.md**

Expected edits:

```markdown
`vibe_work` 是用于实现和验证“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的本地实验项目。
```

Expected: 规则明确后续需求不能只停留在 Runtime Agent 或 control-plane API。

- [x] **Step 2: 更新 README.md**

Expected: README 的当前目标包含“用户前端工作台 -> control-plane API -> K8s sandbox -> runtime-agent”的链路，并登记本阶段新增 spec、plan 和 summary。

- [x] **Step 3: 更新 Coze 路线图**

Expected: `docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md` 把下一阶段改为用户前端工作台基础壳，后续阶段包含文件/日志视图、预览和部署入口。

- [x] **Step 4: 新增范围设计**

Expected: `docs/superpowers/specs/2026-04-28-user-facing-product-scope-design.md` 包含背景、目标、产品范围、后端 API、Agent/Runtime 边界、非目标、阶段要求、验证要求和成功标准。

### Task 3: 更新索引、总结和 handover

- [x] **Step 1: 更新 plan 和 summary 索引**

Expected: `docs/superpowers/plans/README.md` 和 `docs/summaries/README.md` 都登记本阶段文档。

- [x] **Step 2: 新增总结文档**

Expected: `docs/summaries/2026-04-28-user-facing-product-scope-summary.md` 记录范围变更、自动化更新、验证命令和下一阶段建议。

- [x] **Step 3: 更新 handover**

Expected: `docs/handover/2026-04-28-coze-mvp-active-context.md` 顶部目标包含“用户交互前后端产品”，已完成事项新增本阶段记录，下一步优先实现 `apps/web` 前端基础工作台。

### Task 4: 验证、提交和推送

- [x] **Step 1: 检查 Markdown diff**

Run:

```bash
git diff --check
```

Expected: exit code 0。

- [x] **Step 2: 运行 control-plane 测试**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected: exit code 0，当前测试全部通过。

- [x] **Step 3: 运行 control-plane 构建**

Run:

```bash
pnpm --filter @vibe-work/control-plane build
```

Expected: exit code 0。

- [x] **Step 4: 运行 runtime-agent Go 测试**

Run:

```bash
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Working directory: `apps/runtime-agent`

Expected: exit code 0。

- [x] **Step 5: 提交并 push**

Run:

```bash
git add AGENTS.md README.md docs/handover/README.md docs/handover/2026-04-28-coze-mvp-active-context.md docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md docs/superpowers/specs/2026-04-28-user-facing-product-scope-design.md docs/superpowers/plans/2026-04-28-agent-supervision-governance.md docs/superpowers/plans/2026-04-28-user-facing-product-scope.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-agent-supervision-governance-summary.md docs/summaries/2026-04-28-user-facing-product-scope-summary.md docs/summaries/README.md
git commit -m "docs: expand scope to user-facing product"
git push origin codex/coze-mvp-foundation
```

Expected: commit and push succeed. If push fails, record the failure reason, current commit hash and recovery command in summary and handover.

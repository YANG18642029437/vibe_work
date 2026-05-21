# 本机内网 Skill 指引初始化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让“内网穿透配置”页展示由 `vibe-work-local-intranet` Skill 初始化出来的 CLI 安装指引和使用指引。

**Architecture:** Skill 保存结构化 guide JSON；agent-dialog 从当前 workspace 已安装 Skill 读取 guide 并随 local-intranet state 返回；Web 面板只渲染 API 返回的 guide。缺失或格式异常时使用 agent-dialog 内置 fallback。

**Tech Stack:** Markdown Skill、JSON、Fastify、TypeScript、React、Vitest、Testing Library。

---

## File Structure

- Modify: `skills/vibe-work-local-intranet/SKILL.md`  
  增加“页面指引来源”说明，提醒维护者修改 `references/cli-guide.json`。
- Create: `skills/vibe-work-local-intranet/references/cli-guide.json`  
  CLI 安装和使用指引的结构化来源。
- Modify: `apps/agent-dialog/src/local-intranet/local-intranet-types.ts`  
  增加 guide 类型。
- Create: `apps/agent-dialog/src/local-intranet/local-intranet-guide.ts`  
  读取 workspace skill guide，并提供 fallback。
- Modify: `apps/agent-dialog/src/routes/local-intranet-routes.ts`  
  在 state response 中返回 guide。
- Modify: `apps/agent-dialog/tests/local-intranet/local-intranet-routes.test.ts`  
  RED/GREEN 覆盖 skill guide 读取。
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`  
  增加 `LocalIntranetGuide` 类型和 state 字段。
- Modify: `apps/web/src/components/local-intranet/local-intranet-panel.tsx`  
  展示 CLI 安装指引和使用指引。
- Modify: `apps/web/src/components/local-intranet/local-intranet-panel.test.tsx`  
  RED/GREEN 覆盖 guide 渲染。
- Modify: `apps/web/src/pages/project-workspace-page.tsx`  
  将 `localIntranet.state?.guide` 传入面板。
- Modify: `docs/protocols/local-intranet.md`  
  记录 guide 字段和 Skill 来源。
- Modify: `README.md`  
  登记本设计和计划。

## Tasks

- [ ] 写入 spec、plan 和 README 索引。
- [ ] 先写 agent-dialog 路由测试，确认缺少 guide 字段时失败。
- [ ] 先写 Web 面板测试，确认页面缺少指引展示时失败。
- [ ] 添加 Skill guide JSON 和 SKILL.md 维护说明。
- [ ] 实现 agent-dialog guide 类型、读取器和 API 字段。
- [ ] 实现 Web 类型、传参和面板展示。
- [ ] 更新协议文档。
- [ ] 运行 targeted tests、typecheck 和 `git diff --check`。
- [ ] 提交并按需要推送。

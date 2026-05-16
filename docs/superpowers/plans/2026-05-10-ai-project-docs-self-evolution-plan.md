# AI Project Docs Self Evolution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 给 `ai-project-docs` 增加第一版自进化文档分类、跨模块协议入口、运行验收入口和模块任务历史入口。

**Architecture:** 保持现有 `docs/modules/*` 作为模块事实层，新增 `docs/protocols/*` 承载跨模块协议，新增 `docs/runbooks/*` 承载运行验收，新增 `docs/.ai/doc-index.yaml` 作为机器可读文档入口。

**Tech Stack:** Markdown、YAML、现有项目文档结构。

---

## Task 1: 新增跨模块协议文档

**Files:**
- Create: `docs/protocols/README.md`
- Create: `docs/protocols/agent-event.md`
- Create: `docs/protocols/session-runtime.md`

- [x] **Step 1: 创建 protocols 入口和首批协议文档**
- [x] **Step 2: 校验协议文档引用的源码路径存在**

## Task 2: 新增运行验收文档

**Files:**
- Create: `docs/runbooks/README.md`
- Create: `docs/runbooks/smoke-tests.md`

- [x] **Step 1: 创建 runbooks 入口和 smoke tests 文档**
- [x] **Step 2: 校验 smoke 脚本路径存在**

## Task 3: 新增模块任务历史入口

**Files:**
- Create: `docs/modules/control-plane/TASKS.md`
- Create: `docs/modules/agent-dialog/TASKS.md`
- Create: `docs/modules/web/TASKS.md`

- [x] **Step 1: 为三个核心模块创建 `TASKS.md`**
- [x] **Step 2: 在模块 README 的 Read Next 中登记 `TASKS.md`**

## Task 4: 新增机器文档索引

**Files:**
- Create: `docs/.ai/doc-index.yaml`
- Modify: `docs/INDEX.md`
- Modify: `README.md`

- [x] **Step 1: 创建 `docs/.ai/doc-index.yaml`**
- [x] **Step 2: 更新 `docs/INDEX.md` 和 `README.md`**

## Task 5: 增强 ai-project-docs skill

**Files:**
- Modify: `skills/ai-project-docs/SKILL.md`

- [x] **Step 1: 增加文档分类和自进化循环**
- [x] **Step 2: 修正 vibe_work 默认映射，保持只为三个核心模块建包**

## Verification

- [x] `docs/protocols/*`、`docs/runbooks/*`、模块 `TASKS.md` 文件存在。
- [x] `docs/.ai/doc-index.yaml` 能被 Ruby YAML 解析。
- [x] 新文档引用的本地路径存在，支撑目录没有被提升为模块包。

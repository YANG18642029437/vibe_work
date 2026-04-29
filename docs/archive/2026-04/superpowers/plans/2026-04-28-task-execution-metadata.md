# Task 执行元数据 API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 task 增加执行状态和元数据更新 API，让任务中心能记录 sandbox、plan、summary、verification 和 commit。

**Architecture:** 扩展 `ProjectTaskStore` 的 task 更新能力；在 `server.ts` 中新增 `PATCH /tasks/:id`；使用现有 `TaskRecord` 字段，不引入数据库或执行队列。

**Tech Stack:** TypeScript、Fastify、Node `node:test`、tsx、pnpm。

---

### Task 1: 编写失败测试

**Files:**
- Modify: `apps/control-plane/src/project-task-store.test.ts`
- Modify: `apps/control-plane/src/project-task-api.test.ts`

- [x] **Step 1: 增加 store 更新测试**

覆盖：

```text
updateTask updates execution metadata
updateTask rejects missing task
```

- [x] **Step 2: 增加 API 更新测试**

覆盖：

```text
PATCH /tasks/:id updates execution metadata
PATCH /tasks/:id rejects invalid status
PATCH /tasks/:id rejects empty payload
```

- [x] **Step 3: 运行测试确认失败**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
FAIL because updateTask and PATCH /tasks/:id do not exist yet
```

### Task 2: 实现 store 更新

**Files:**
- Modify: `apps/control-plane/src/project-task-store.ts`

- [x] **Step 1: 增加 UpdateTaskInput**

字段：

```ts
status?: TaskStatus;
planPath?: string | null;
summaryPath?: string | null;
sandboxId?: string | null;
verificationStatus?: VerificationStatus;
commitHash?: string | null;
```

- [x] **Step 2: 实现 updateTask**

读取旧 task，合并可更新字段，刷新 `updatedAt`，不存在时抛 `TASK_NOT_FOUND`。

- [x] **Step 3: store 测试通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
store update tests pass
```

### Task 3: 实现 API 更新

**Files:**
- Modify: `apps/control-plane/src/server.ts`

- [x] **Step 1: 增加枚举校验**

新增 `parseTaskStatus`、`parseVerificationStatus`。

- [x] **Step 2: 新增 PATCH /tasks/:id**

校验至少一个字段，校验字符串/null 字段，调用 `projectTaskStore.updateTask`。

- [x] **Step 3: API 测试通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
all control-plane tests pass
```

### Task 4: 文档、验证、提交推送

**Files:**
- Modify: `README.md`
- Modify: `apps/control-plane/README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-28-task-execution-metadata-summary.md`

- [x] **Step 1: 更新索引和 API 文档**

登记本阶段 spec、plan、summary 和 `PATCH /tasks/:id`。

- [x] **Step 2: 写 summary**

记录目标、实现、测试、限制和下一步。

- [x] **Step 3: 最终验证**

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

- [x] **Step 4: commit and push**

Run:

```bash
git add README.md apps/control-plane/README.md apps/control-plane/src/project-task-store.ts apps/control-plane/src/project-task-store.test.ts apps/control-plane/src/project-task-api.test.ts apps/control-plane/src/server.ts docs/superpowers/specs/2026-04-28-task-execution-metadata-design.md docs/superpowers/plans/2026-04-28-task-execution-metadata.md docs/superpowers/plans/README.md docs/summaries/2026-04-28-task-execution-metadata-summary.md docs/summaries/README.md docs/handover/2026-04-28-coze-mvp-active-context.md
git commit -m "feat: add task execution metadata api"
git push origin codex/coze-mvp-foundation
```

Expected:

```text
commit and push succeed
```

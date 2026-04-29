# 项目对话 SSE 实时流 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or equivalent TDD flow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将项目对话从“busy 轮询刷新”升级为“后端 SSE 推送 + 前端 EventSource 实时订阅”，让事件流体验更接近 Coze 项目内连续对话。

**Architecture:** Java control-plane 新增按 `id` 增量查询与 SSE stream 接口；Web 新增 EventSource 订阅器和游标管理，SSE 失败时回退既有轮询。整体保持现有 task conversation 表结构和事件语义兼容。

**Tech Stack:** Spring Boot (JDK 21), MyBatis-Plus + XML, React + Vite + TypeScript, Vitest。

---

### Task 1: 补齐后端增量查询能力

**Files:**

- Modify: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/mapper/TaskConversationMapper.java`
- Modify: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/mapper/TaskConversationMapper.xml`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/TaskConversationService.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/TaskConversationServiceImpl.java`

- [x] 新增 `selectAfterIdByTaskId(taskId, afterId, limit)` mapper 方法与 XML SQL。
- [x] 新增 service `listAfterId(taskId, afterId, limit)`，并对 `afterId/limit` 做边界保护。
- [x] 保持旧 `list(taskId, limit)` 兼容，不改已有调用点。

### Task 2: 新增 Java SSE 对话流接口

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`

- [x] 新增 `GET /tasks/{id}/conversations/stream`（`produces = text/event-stream`）。
- [x] 实现 `conversation` + `heartbeat` 事件发送，payload 含 `cursor`。
- [x] 支持 `afterId` 游标和合理默认参数（`pollIntervalMs`、`maxDurationMs`）。
- [x] `conversationView` 中补充 `id` 字段，供前端做游标续传。

### Task 3: 前端 EventSource 订阅接入

**Files:**

- Modify: `apps/web/src/types/workbench.ts`
- Modify: `apps/web/src/lib/workbench/api.ts`
- Modify: `apps/web/src/hooks/use-workbench-page.ts`

- [x] 新增 SSE payload 类型与 `conversation id` 字段。
- [x] 新增 `subscribeTaskConversations(...)` API 方法，封装 EventSource 打开/关闭与事件回调。
- [x] 在 `useWorkbenchPage` 中引入订阅生命周期（task 切换重连、卸载关闭）。
- [x] SSE 正常时走推送更新；SSE 不可用时仅 busy 期间启用轮询兜底。

### Task 4: 测试与回归验证

**Files:**

- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`
- Modify: `apps/web/src/App.test.tsx`

- [x] Java 测试覆盖：
  - conversations 返回 `id`
  - stream 新增代码通过 `mvn test/package` 编译与回归验证（后续可补 Spring MVC integration test）
- [x] Web 测试覆盖：
  - 模拟 EventSource 推送后 UI 即时出现新增事件
  - 保持既有关键用例通过
- [x] 执行回归：
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
  - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
  - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
  - `git diff --check`

### Task 5: 文档闭环、提交与推送

**Files:**

- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-project-conversation-sse-live-stream-summary.md`

- [x] 写总结文档，记录行为变化、验证命令、残余风险。
- [x] 更新 README 与索引登记。
- [x] 更新 handover，给出下一阶段建议（runtime 真流式输出、pi-agent runtime 深度接入、真实部署）。
- [x] 提交并推送：
  - `git add -A`
  - `git commit -m "feat: add sse conversation streaming"`
  - `git push origin codex/coze-mvp-foundation`

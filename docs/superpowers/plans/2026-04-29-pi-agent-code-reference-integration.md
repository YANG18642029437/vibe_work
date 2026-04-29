# pi-agent 结构化 code_reference 集成 Implementation Plan

**Goal:** 让 `pi-agent` 输出结构化 `codeReferences`，并在 Java 规划链路中优先转为 `code_reference` 对话事件。

**Architecture:** `apps/pi-agent -> PiAgentPlanningClient -> AiPlanning -> ProjectTaskController conversation events`。

---

### Task 1: Extend pi-agent planning response

**Files:**

- `apps/pi-agent/src/planning/planning-schema.ts`
- `apps/pi-agent/src/planning/rule-based-planner.ts`
- `apps/pi-agent/src/providers/openai-compatible-provider.ts`
- `apps/pi-agent/src/planning.test.ts`

- [x] 为 `PlanningBuildResponse` 增加 `codeReferences`。
- [x] 规则规划与 mock 规划输出结构化引用。
- [x] provider 解析可选 `codeReferences` 并补充提示词。
- [x] pi-agent 测试断言 `codeReferences`。

### Task 2: Consume references in Java planning

**Files:**

- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AiPlanningSupport.java`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/PiAgentPlanningClient.java`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`

- [x] `AiPlanning` 增加 `codeReferences` 并兼容旧构造。
- [x] `PiAgentPlanningClient` 读取 `codeReferences`。
- [x] `appendPlanningConversationEvents` 改为使用结构化引用写 `code_reference`。

### Task 3: Verify Java behavior with tests

**Files:**

- `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/AiPlanningSupportTest.java`
- `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectTaskControllerTest.java`

- [x] `AiPlanningSupportTest` 增加 `codeReferences` 解析断言。
- [x] `ProjectTaskControllerTest` 增加 structured reference 事件断言。

### Task 4: Verification and docs

**Files:**

- `README.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`
- `docs/summaries/2026-04-29-pi-agent-code-reference-integration-summary.md`

- [x] 验证 `pi-agent /healthz + /v1/planning/build`（通过 `pnpm --filter @vibe-work/pi-agent test`）。
- [x] 验证 Java `PiAgentPlanningClient` 与 `ai-plan/ai-run` 兼容链路（Java tests）。
- [x] 执行 `web test/build`、`java test/build`、`git diff --check`。
- [x] 更新索引与交接文档。
- [ ] commit 与 push。

# pi-agent session/transcript 启动闭环 Implementation Plan

**Goal:** 在不引入复杂 runtime 的前提下，为 `pi-agent` 增加最小 session/transcript 能力，并由 Java 链路传递 `sessionKey`。

---

### Task 1: Extend pi-agent request/response schema

**Files:**

- `apps/pi-agent/src/planning/planning-schema.ts`
- `apps/pi-agent/src/planning/planning-service.ts`

- [x] `PlanningBuildRequest` 增加 `sessionKey`。
- [x] `PlanningBuildResponse` 增加 `sessionKey`。
- [x] `sessionKey` 归一化与默认值逻辑。

### Task 2: Add transcript store

**Files:**

- `apps/pi-agent/src/config.ts`
- `apps/pi-agent/src/sessions/transcript-store.ts` (new)
- `apps/pi-agent/src/planning/planning-service.ts`

- [x] 新增 transcript 目录配置 `PI_AGENT_TRANSCRIPT_DIR`。
- [x] 每次 planning 完成后追加 JSONL transcript。
- [x] 目录自动创建，写入失败不影响 planning 主流程（记录 warning）。

### Task 3: Wire Java sessionKey

**Files:**

- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/PiAgentPlanningClient.java`
- `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/AiPlanningSupportTest.java`

- [x] Java 请求体增加 `sessionKey`。
- [x] 测试断言 `sessionKey` 存在且可追踪。

### Task 4: Tests and docs

**Files:**

- `apps/pi-agent/src/planning.test.ts`
- `README.md`
- `docs/superpowers/plans/README.md`
- `docs/summaries/README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`
- `docs/summaries/2026-04-29-pi-agent-session-transcript-bootstrap-summary.md` (new)

- [x] 验证 `pi-agent /healthz + /v1/planning/build`（包含 transcript 行为测试）。
- [x] 验证 Java test/build 与 web test/build。
- [x] `git diff --check` 通过。
- [x] 更新文档索引、handover、总结并 commit/push。

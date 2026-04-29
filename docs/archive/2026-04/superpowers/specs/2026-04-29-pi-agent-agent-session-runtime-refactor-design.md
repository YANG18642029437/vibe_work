# pi-agent AgentSession Runtime 重构设计文档

日期：2026-04-29

## 背景

上一阶段已经完成 `apps/pi-agent` 的 coding-agent bootstrap：具备 `resource-loader / tool-registry / event-bus / session-manager / coding-agent-host`，并为 `/v1/planning/build` 增加 `runtime` 元数据。

用户本轮要求进一步“按 `pi-mono/packages/coding-agent` 重构 pi-agent”。仅有 bootstrap 结构不足以体现 `pi-mono` 的核心抽象（`AgentSession`、`AgentSessionRuntime`、`SDK` 工厂层），因此需要继续向 runtime 形态演进。

## 参考基线（pi-mono）

本轮参考以下一手文件：

1. `packages/coding-agent/src/core/agent-session.ts`
2. `packages/coding-agent/src/core/agent-session-runtime.ts`
3. `packages/coding-agent/src/core/sdk.ts`
4. `packages/coding-agent/src/core/session-manager.ts`
5. `packages/coding-agent/src/core/resource-loader.ts`
6. `packages/coding-agent/src/core/tools/index.ts`

提取的关键原则：

1. **Session 是一等对象**：不是“函数式调用后即丢弃”的临时上下文，而是可订阅事件、具备稳定 id 的运行实体。
2. **Runtime 负责会话替换和生命周期**：上层服务不直接操纵底层资源装配。
3. **SDK 工厂封装创建逻辑**：避免业务层散落初始化细节。
4. **SessionManager 保持 JSONL 可演进格式**：header + entries，支持后续 tree/branch 扩展。

## 目标

1. 在 `apps/pi-agent` 中新增与 `pi-mono` 对齐的三层结构：
   - `core/agent-session.ts`
   - `core/agent-session-runtime.ts`
   - `core/sdk.ts`
2. 将当前 `PlanningService -> CodingAgentHost` 调用链重构为：
   - `PlanningService -> AgentSessionRuntime -> AgentSession`
3. 保持 `/v1/planning/build` 外部协议兼容：
   - 原响应字段不变
   - `runtime` 字段继续保留
4. 清理已被替代的旧模块，避免重复职责。

## 非目标

1. 不引入完整 `@mariozechner/pi-coding-agent` 依赖。
2. 不在本阶段实现真实 tool execution（bash/read/edit/write 实际执行）或多轮 streaming 对话协议。
3. 不改 Java control-plane API 协议。
4. 不改 Web 交互流程。

## 目标架构

```text
POST /v1/planning/build
  -> PlanningService
    -> AgentSessionRuntime.runPlanning(request)
      -> AgentSession.startTurn()
      -> provider/rule-based 产出 planning
      -> AgentSession.finishTurn(planning)
      -> SessionManager.appendPlanning(...)
    -> 返回 PlanningBuildResponse + runtime
```

## 模块设计

### 1) AgentSession

路径：`apps/pi-agent/src/core/agent-session.ts`

职责：

1. 持有单个 session 的上下文：`sessionId / sessionKey / resources / tools`。
2. 生命周期方法：
   - `startTurn(request)`：生成 planning input，发出 `session_start/resource_loaded/tool_registry_ready/turn_start`。
   - `finishTurn(planning)`：落盘并发出 `planning_result/turn_end`。
3. 暴露 `runtimeMetadata()` 供 API 响应写入。

### 2) AgentSessionRuntime

路径：`apps/pi-agent/src/core/agent-session-runtime.ts`

职责：

1. 负责创建与缓存 `AgentSession`。
2. 负责把 `PlanningBuildRequest` 和 planning executor 串起来：
   - 先进入 session turn
   - 调用 executor（provider 或 rule-based）
   - 再完成 session turn 与 metadata 汇总
3. 对 `PlanningService` 提供单一入口，避免其直接感知资源、工具、落盘细节。

### 3) SDK 工厂

路径：`apps/pi-agent/src/core/sdk.ts`

职责：

1. 暴露 `createAgentSessionRuntime(config)`。
2. 封装 `ResourceLoader/ToolRegistry/SessionManager` 的创建，统一装配。
3. 让 `PlanningService` 只依赖 runtime 接口。

## 与现有模块关系

1. `coding-agent-host.ts` 被新 runtime 结构替代，删除。
2. `transcript-store.ts` 已失去调用路径，删除。
3. `planning-schema.ts` 扩展事件类型：新增 `turn_start`、`turn_end`。
4. `planning.test.ts` 增加 runtime turn 事件断言。

## 验证策略

1. `apps/pi-agent/src/planning.test.ts`：
   - 断言 `runtime.events` 含 `turn_start` 与 `turn_end`。
   - 断言 session JSONL 仍为 `session -> message -> custom` 兼容结构。
2. 全链路回归：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

## 验收标准

1. `PlanningService` 不再直接依赖 `CodingAgentHost`。
2. `apps/pi-agent` 存在 `AgentSession + AgentSessionRuntime + sdk` 三层，并可运行。
3. `/v1/planning/build` 协议兼容且 runtime metadata 增强。
4. 测试与构建全通过。
5. 文档（设计/计划/总结）和索引已登记，阶段完成后 commit + push。

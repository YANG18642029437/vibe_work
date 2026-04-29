# pi-agent coding-agent bootstrap 重构设计文档

日期：2026-04-29

## 背景

用户要求 `apps/pi-agent` 参考 `https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent` 重构。当前 `apps/pi-agent` 已经具备 `/healthz`、`/v1/planning/build`、provider fallback、`sessionKey` 和 transcript JSONL，但内部仍主要是 `PlanningService + provider + rule-based` 的规划服务形态，还没有清晰体现 `pi-coding-agent` 的 session、resource、tool、event 和 Agent Host 边界。

本阶段目标不是直接搬运完整 `pi-mono`，而是把 `pi-mono/packages/coding-agent` 中可落地的小闭环转化为本项目的内部模块边界，并保持 Java control-plane 与前端行为兼容。

## pi-mono 观察结论

本轮参考了本地克隆的 `pi-mono/packages/coding-agent`，重点读取：

1. `src/core/agent-session.ts`
   - `AgentSession` 是核心生命周期抽象，统一管理 session、event subscription、model、tool、compaction 和 prompt。
2. `src/core/session-manager.ts` 与 `docs/session-format.md`
   - session 使用 JSONL，并用 `type/id/parentId/timestamp` 形成可分支的 entry tree。
   - 首行是 `session` header，后续是 message、model change、compaction、custom entry 等。
3. `src/core/resource-loader.ts`
   - resource loader 负责读取系统提示词、context files、skills、prompts、extensions，避免这些能力散落在调用层。
4. `src/core/tools/index.ts`
   - 工具通过 registry/definition 统一暴露，内置边界包括 `read/bash/edit/write/grep/find/ls`。
5. `src/core/event-bus.ts`
   - runtime 内部用轻量事件总线解耦事件生产与监听。
6. `docs/sdk.md`
   - SDK 层通过 `createAgentSession` / `AgentSessionRuntime` 包装 session、resources、tools 和 event streaming。

对 `vibe_work` 的转化原则：

1. 保留 `apps/pi-agent` 作为独立 Agent Host。
2. Java 只调用领域 API，不直接接触 provider key、prompt、resource 或 tool registry。
3. 本阶段只实现可验证的 headless planning runtime bootstrap。
4. 后续再扩展真正 streaming、tool calling、session branching、compaction 和 Dashboard。

## 目标

1. 在 `apps/pi-agent/src/core/` 中引入 coding-agent 风格核心边界：
   - `event-bus.ts`
   - `resource-loader.ts`
   - `tool-registry.ts`
   - `coding-agent-host.ts`
2. 在 `apps/pi-agent/src/sessions/` 中新增 pi-style `SessionManager`：
   - session header 使用 `type=session/version/id/timestamp/cwd/key`。
   - session entry 使用 `type/id/parentId/timestamp`。
   - planning 请求和结果写成结构化 entries。
3. `PlanningService` 改为委托 `CodingAgentHost` 处理：
   - sessionKey/sessionId 解析。
   - resource 加载。
   - tool registry 快照。
   - runtime events 收集。
   - transcript/session 落盘。
4. `/v1/planning/build` 响应保持现有字段兼容，并新增可选 `runtime` 元数据：
   - `sessionId`
   - `sessionKey`
   - `events`
   - `resources`
   - `tools`
5. 测试覆盖新 runtime metadata 与 pi-style session JSONL。

## 非目标

1. 不直接引入 `@mariozechner/pi-coding-agent` npm 包。
2. 不实现真实 LLM tool calling。
3. 不实现 session tree 导航、fork、clone 或 compaction。
4. 不改变 Java control-plane 的返回结构要求；Java 可忽略新增 `runtime` 字段。
5. 不改前端页面。
6. 不新增 Docker/K8s 级验证，因为本阶段不改变 sandbox/runtime-agent 执行链路。

## 目标架构

```text
POST /v1/planning/build
  -> planning-controller
  -> PlanningService
    -> CodingAgentHost
      -> SessionManager
      -> ResourceLoader
      -> ToolRegistry
      -> EventBus
    -> provider / rule-based planner
    -> CodingAgentHost.recordPlanning(...)
      -> pi-style session JSONL
      -> legacy transcript JSONL compatibility record
```

## 模块设计

### 1. EventBus

路径：`apps/pi-agent/src/core/event-bus.ts`

最小接口：

```ts
export interface EventBus<TEvent> {
  emit(event: TEvent): void;
  drain(): TEvent[];
}
```

用途：

1. 收集 `session_start`、`resource_loaded`、`tool_registry_ready`、`planning_result`。
2. 暂不实现订阅器，避免复杂化。

### 2. ResourceLoader

路径：`apps/pi-agent/src/core/resource-loader.ts`

职责：

1. 从 `PI_AGENT_RESOURCE_DIR` 或默认 `pi-resources` 读取 `SYSTEM.md`。
2. 返回 `resources` metadata，不把大段 prompt 暴露给 Java。
3. 后续可扩展 `skills/prompts/extensions`。

### 3. ToolRegistry

路径：`apps/pi-agent/src/core/tool-registry.ts`

职责：

1. 提供 coding-agent 风格工具集合。
2. 第一阶段只返回 metadata：
   - `read`
   - `grep`
   - `find`
   - `ls`
   - `bash`
   - `write`
3. 默认 `planning` 阶段暴露只读工具与执行建议，不实际执行工具。

### 4. SessionManager

路径：`apps/pi-agent/src/sessions/session-manager.ts`

职责：

1. 将 `sessionKey` 映射到稳定 `sessionId` 和 JSONL 文件。
2. 若文件不存在，先写 session header。
3. 写入两类 entry：
   - `message`：用户 prompt。
   - `custom`：planning result，`customType=planning_result`。
4. 使用 `parentId` 串联 entries，形成最小 tree-compatible JSONL。

### 5. CodingAgentHost

路径：`apps/pi-agent/src/core/coding-agent-host.ts`

职责：

1. `beginPlanning(request)`：
   - resolve session。
   - load resources。
   - load tools。
   - emit runtime events。
   - 返回 planning input 和 runtime context。
2. `completePlanning(context, planning)`：
   - append session entries。
   - 返回 `runtime` metadata。

## API 兼容设计

现有响应字段保持：

```json
{
  "mode": "pi-rule-based",
  "sessionKey": "project_project_1__task_task_1",
  "prompt": "生成一个 html 页面",
  "strategy": "html_scaffold",
  "steps": ["..."],
  "command": "...",
  "codeReferences": [],
  "latencyMs": 10
}
```

新增字段：

```json
{
  "runtime": {
    "sessionId": "session_xxx",
    "sessionKey": "project_project_1__task_task_1",
    "events": [
      { "type": "session_start", "sessionId": "session_xxx" },
      { "type": "resource_loaded", "name": "system_prompt" },
      { "type": "tool_registry_ready", "tools": ["read", "grep", "find", "ls", "bash", "write"] },
      { "type": "planning_result", "strategy": "html_scaffold" }
    ],
    "resources": [
      { "type": "system_prompt", "path": "pi-resources/SYSTEM.md", "loaded": true }
    ],
    "tools": ["read", "grep", "find", "ls", "bash", "write"]
  }
}
```

Java `PiAgentPlanningClient` 不需要读取 `runtime`，保持旧解析逻辑即可。

## 测试策略

1. `apps/pi-agent/src/planning.test.ts`
   - 增加测试：planning response 包含 `runtime.sessionId`、events、resources、tools。
   - 增加测试：session JSONL 首行为 `type=session`，后续包含 `message` 和 `custom/planning_result`。
2. 回归：
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
   - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
   - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
   - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
   - `git diff --check`

## 验收标准

1. `apps/pi-agent` 内部不再只有 planning/provider 直连结构，而有 coding-agent 风格 host 边界。
2. `/v1/planning/build` 仍兼容 Java 当前消费方式。
3. 响应新增 runtime metadata，能证明 session/resource/tool/event 已被装配。
4. session JSONL 具备 pi-style header 和 entry tree 基础字段。
5. 文档、测试、构建、提交和 push 均完成。

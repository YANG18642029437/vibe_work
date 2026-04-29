# pi-agent session/transcript 启动闭环设计文档

日期：2026-04-29

## 背景

`apps/pi-agent` 已完成 headless planning 和结构化 `codeReferences` 输出，但尚未建立最小 session/transcript 机制。为了贴近 `pi-mono` 的 session/transcript 演进方向，需要先落地一个可验证、低风险的小闭环。

## 目标

1. `POST /v1/planning/build` 支持可选 `sessionKey`。
2. `pi-agent` 将每次 planning 请求/响应写入本地 transcript（JSONL）。
3. Java `PiAgentPlanningClient` 自动构造并传递 `sessionKey`（由 `projectId/taskId` 派生）。
4. 保持现有 API 兼容，不影响前端与 control-plane 现有调用。

## 非目标

1. 不实现 session 恢复策略或多轮上下文回放。
2. 不新增 Dashboard、SSE、WebSocket。
3. 不引入 tool registry 或 runtime host 完整装配。

## 方案

### 1) API 扩展

`PlanningBuildRequest` 新增：

```json
{
  "sessionKey": "project_project_1__task_task_1"
}
```

`PlanningBuildResponse` 新增回显：

```json
{
  "sessionKey": "project_project_1__task_task_1"
}
```

若未提供 `sessionKey`，`pi-agent` 自动生成 `anonymous_<timestamp>`。

### 2) transcript 存储

新增 `TranscriptStore`（`apps/pi-agent/src/sessions/transcript-store.ts`）：

1. 默认目录：`.pi-bot/sessions/transcripts`（可通过 `PI_AGENT_TRANSCRIPT_DIR` 覆盖）。
2. 文件命名：`<sessionKey>.jsonl`（非法字符归一化）。
3. 每条记录包含：
   - `timestamp`
   - `sessionKey`
   - `prompt`
   - `strategy`
   - `command`
   - `mode`
   - `codeReferences`
4. 采用 `appendFile + newline`，保证实现最小化。

### 3) Java 集成

`PiAgentPlanningClient` 在请求体中增加 `sessionKey`：

```text
project_<projectId>__task_<taskId>
```

若 `projectId/taskId` 缺失，回退到 `default`。

## 测试策略

1. `apps/pi-agent`：
   - 新增测试：传入 `sessionKey` 后，响应回显该值并在 transcript 目录生成对应 `.jsonl`，且内容包含 strategy/command。
2. `apps/control-plane-java`：
   - 更新 `AiPlanningSupportTest`：验证发给 `pi-agent` 的请求体包含 `sessionKey`。
3. 回归：
   - `pi-agent test/build`
   - `control-plane-java test/build`
   - `web test/build`
   - `git diff --check`

## 验收标准

1. `pi-agent` 可接收/回显 `sessionKey`。
2. 本地 transcript 文件按 session 追加记录。
3. Java 到 `pi-agent` 的请求包含稳定 `sessionKey`。
4. 全量测试与构建通过。

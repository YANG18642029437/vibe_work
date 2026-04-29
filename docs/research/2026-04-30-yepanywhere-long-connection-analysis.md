# yepanywhere 稳定长连接实现分析（Codex / Claude）

更新时间：2026-04-30

## 目标

分析 `https://github.com/kzahel/yepanywhere` 如何实现对 Codex / Claude 的稳定长连接，并提炼可落地到 `vibe_work`（含 OpenSandbox 替换方向）的最小实现方案。

## 一句话结论

`yepanywhere` 的稳定性不是来自单点技术，而是“长生命周期 Agent 进程 + Supervisor 状态机 + 多通道重连合流 + 批准/排队治理”四层组合。  
其中 Codex 主路径是 `codex app-server` JSON-RPC 持久进程，不是每轮一次 `codex exec`。

## 核心证据（源码）

### 1. Provider 层：不是 pty 包装，而是官方 SDK / 协议集成

- 依赖同时包含 `@openai/codex-sdk` 和 `@anthropic-ai/claude-agent-sdk`：
  - `/tmp/yepanywhere-analysis/packages/server/package.json:18`
  - `/tmp/yepanywhere-analysis/packages/server/package.json:21`

### 2. Codex 主路径：`codex app-server --listen stdio://`

- 启动持久进程并维持 JSON-RPC 通道：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:396`
- 会话级动作使用 `thread/start` 或 `thread/resume`：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1130`
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1134`
- 每轮对话调用 `turn/start`，并可在进行中 `turn/steer`：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1212`
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1043`
- 进程存活由 `isAlive()` 参与治理：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:365`

### 3. Codex 批准链路：服务端请求回调（命令/改文件）

- 命令批准请求：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1349`
- 文件变更批准请求：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1409`
- 还覆盖了 `tool/requestUserInput`：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/codex.ts:1534`

### 4. Claude 路径：`@anthropic-ai/claude-agent-sdk` 的 `query()`

- 直接引入 SDK 并封装 `query()`：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:10`
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:272`
- 包含中断、模型发现、进程存活等运行态控制：
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:518`
  - `/tmp/yepanywhere-analysis/packages/server/src/sdk/providers/claude.ts:530`

### 5. Supervisor/Process：稳定性的治理中枢

- `Process` 内置双桶消息缓冲（15~30s）用于晚加入客户端回放：
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:109`
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:116`
- 支持并发批准请求队列、延迟消息队列、流式文本补齐：
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:124`
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:180`
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Process.ts:1231`
- `Supervisor` 做 provider 差异化 stale 策略（Codex 更长阈值）：
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Supervisor.ts:57`
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Supervisor.ts:59`
  - `/tmp/yepanywhere-analysis/packages/server/src/supervisor/Supervisor.ts:1579`

### 6. 重连与合流：订阅先挂载，再快照，再回放

- 订阅逻辑显式“先订阅后取状态”，避免竞态丢事件：
  - `/tmp/yepanywhere-analysis/packages/server/src/subscriptions.ts:52`
  - `/tmp/yepanywhere-analysis/packages/server/src/subscriptions.ts:98`
- 连接后回放历史并补齐流式残片：
  - `/tmp/yepanywhere-analysis/packages/server/src/subscriptions.ts:200`
  - `/tmp/yepanywhere-analysis/packages/server/src/subscriptions.ts:211`

### 7. 备选路径：`codex exec + resume` 也有，但不是主稳定链路

- 文档中明确 first turn 用 `codex exec --oss --json`，后续 `codex exec resume <session_id>`：
  - `/tmp/yepanywhere-analysis/docs/codex-oss.md:73`
  - `/tmp/yepanywhere-analysis/docs/codex-oss.md:74`

## 重连模型的关键思想

`yepanywhere` 内部文档说明其故意使用三路合流：

1. 持久化 JSONL（磁盘）
2. 运行中进程内存回放
3. 实时流更新

并承认 Codex 的 live message 与 persisted JSONL message 在当前集成里不共享稳定 UUID，需要语义去重/收敛策略：

- `/tmp/yepanywhere-analysis/docs/research/codex-session-reconnect-model.md:16`
- `/tmp/yepanywhere-analysis/docs/research/codex-session-reconnect-model.md:22`

## 对 `vibe_work` 的可落地方案（OpenSandbox 替换方向）

### 目标边界

- 保留 `apps/pi-agent` 作为 AI 领域边界与会话编排入口。
- 弱化/废弃 `runtime-agent` 的本地任务流，改为“容器内长生命周期 Codex/Claude Agent 会话”。
- Java control-plane 继续只做项目/任务账本、权限、审计和 UI 编排。

### 最小架构

1. `apps/pi-agent` 新增 `AgentSessionSupervisor`（概念对齐 yepanywhere 的 `Supervisor + Process`）。
2. 每个 task 绑定一个 session worker（运行在 OpenSandbox 容器内）：
   - Codex 优先 `app-server` 持久 JSON-RPC。
   - Claude 使用官方 SDK 持久会话。
3. 对外暴露统一会话 API：
   - `POST /v1/agent-sessions`（create/start）
   - `POST /v1/agent-sessions/{id}/messages`（turn/start 或 steer）
   - `POST /v1/agent-sessions/{id}/approvals/{requestId}`（approve/deny）
   - `GET /v1/agent-sessions/{id}/events/stream`（SSE）
   - `POST /v1/agent-sessions/{id}/interrupt`
4. 会话存储分三层：
   - Durable transcript（DB/对象存储）
   - In-memory replay buffer（短时）
   - Live event stream（SSE）

### 为什么这比“纯 `codex exec` 循环”更稳

- `exec` 模式每轮重建进程，恢复点和中断控制弱。
- `app-server` / SDK 模式天然支持 thread/turn 生命周期、批准回调、进程级 liveness 检测与中途 steer。
- 结合 Supervisor 后，断网、页面刷新、容器暂时抖动时更容易做“可回放 + 可恢复 + 可追责”。

### 风险与约束

1. Codex live 与持久 transcript 的 ID 不总是同一命名空间，需要合流去重策略。
2. OpenSandbox 容器回收策略会影响长会话稳定性，需要 session TTL 与保活策略配套。
3. 批准链路必须全量审计（命令、文件、人工反馈），避免“看起来通过但不可追溯”。

## 推荐实施顺序（MVP）

1. 在 `apps/pi-agent` 落 `SessionSupervisor + Process` 最小骨架（先单 provider：Codex）。
2. 接入 Codex `app-server` 通道（先支持 `thread/start + turn/start + approve`）。
3. 接入 SSE：connected -> replay -> live 三段式。
4. 接入 OpenSandbox：把 provider 进程运行位置切到 sandbox 容器。
5. 再补 `interrupt/steer/queue/stale-cleanup` 与 Claude provider。

## 与当前仓库方向的关系

该方案与现有长期约束一致：

- AI provider key 继续仅在 `apps/pi-agent` 持有。
- Java 不承载 prompt/provider 实现，只调 `pi-agent` 领域 API。
- 前端继续围绕项目/任务体验，不暴露底层容器细节。


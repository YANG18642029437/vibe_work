# yepanywhere Server/Client 对位分析（映射到 vibe_work）

日期：2026-05-08  
分支：`codex/yepanywhere-core-mapping-20260508`

## 目的

基于 `yepanywhere/docs` 与源码，梳理其核心 `server/client` 实现逻辑，并映射到本项目：

- `apps/agent-dialog`（对应 yepanywhere server 运行时核心）
- `apps/web`（对应 yepanywhere client 会话页与连接层）

本分析只覆盖当前 MVP 主链路需要的核心能力，不覆盖 yepanywhere 的 relay、移动推送、多端远程控制等扩展能力。

## 参考文档（yepanywhere）

- `docs/project/project-overview-and-status.md`
- `docs/archive/message-data-flow-architecture.md`
- `docs/project/multi-provider-integration.md`
- `docs/plans/deferred-message-queue.md`
- `docs/plans/unify-subscription-handlers.md`
- `docs/research/provider-capabilities.md`
- `docs/research/codex-session-reconnect-model.md`
- `docs/project/connection-matrix.md`

## 一、yepanywhere 核心实现逻辑（抽象）

### 1) Server 侧

1. `routes/sessions.ts` 接收 `resume`/`queue`/`interrupt`/`approval` 请求。  
2. `Supervisor` 维护 `sessionId -> Process` 映射，优先复用已有 process。  
3. `Process` 管理单会话生命周期：状态机、message queue、deferred queue、approval、replay。  
4. `Provider`（Claude/Codex/Gemini）通过统一接口运行，产出归一化事件。  
5. `subscriptions.ts` 统一订阅逻辑：先订阅 live，再发 `connected`，再 replay，最后持续推流。  
6. 客户端断线后，依赖 `replay + persisted transcript + live stream` 收敛状态。

### 2) Client 侧

1. 会话页输入框提交后进入 `handleSend`。  
2. 无 owner 用 `resumeSession`，有 owner 用 `queueMessage`，失败再 fallback resume。  
3. 通过连接层（SSE/WS/secure relay）订阅会话流。  
4. 先加载持久消息，再合并流式消息，处理 reconnect 场景下的去重与收敛。  
5. 工具调用、思考过程、approval、deferred queue 在同一会话 UI 统一展示。

## 二、模块对位映射（Server -> agent-dialog）

| yepanywhere | 角色 | vibe_work 对应 | 当前状态 |
|---|---|---|---|
| `packages/server/src/routes/sessions.ts` | 会话 API 入口 | `apps/agent-dialog/src/routes/session-routes.ts` | 已有 create/get/message/stream；interrupt/approval 待完善 |
| `packages/server/src/supervisor/Supervisor.ts` | session-process 映射与复用调度 | `apps/agent-dialog/src/sessions/session-supervisor.ts` | 已有最小映射；缺 worker queue、capacity、stale cleanup |
| `packages/server/src/supervisor/Process.ts` | 单会话生命周期中心 | `apps/agent-dialog/src/sessions/dialog-process.ts` | 已有串行 turn 与 externalSessionId 复用；缺完整状态机与 approval/interruption |
| `packages/server/src/sdk/messageQueue.ts` | 入队与 provider 消费解耦 | `apps/agent-dialog/src/sessions/message-queue.ts` | 已有基础队列；与长期 iterator 的深度整合待补 |
| `packages/server/src/subscriptions.ts` | 统一订阅/connected/replay/live | `apps/agent-dialog/src/sessions/session-subscription.ts` | 已实现单浏览器接管 + connected + replay；心跳与增强事件待补 |
| `packages/server/src/sdk/providers/claude.ts` | Claude provider（resume + stream） | `apps/agent-dialog/src/providers/claude-provider.ts` | 已最小接入；后续接完整 approval/interrupt |
| `packages/server/src/sdk/providers/codex.ts` | Codex app-server 常驻 JSON-RPC | `apps/agent-dialog/src/providers/codex-app-server-provider.ts` | 已对齐 `codex app-server --listen stdio://` 路径，`codex_exec` 已下线 |

## 三、模块对位映射（Client -> web）

| yepanywhere | 角色 | vibe_work 对应 | 当前状态 |
|---|---|---|---|
| `client/pages/SessionPage.tsx` | 会话主页面与发送调度 | `apps/web/src/pages/project-workspace-page.tsx` + `components/chat/agent-dialog-panel.tsx` | 已有三栏工作台和会话面板 |
| `client/components/MessageInput.tsx` | 输入、回车发送、队列、附件等 | `apps/web/src/components/chat/agent-dialog-panel.tsx` | 已支持回车发送与基础工具条；附件/历史输入/完整 slash 工具待补 |
| `client/hooks/useSessionStream.ts` | 会话流订阅与重连 | `apps/web/src/hooks/use-agent-session-stream.ts` | 已支持 EventSource 和命名事件；连接状态细化可继续增强 |
| `client/hooks/useSessionMessages.ts` | 持久消息 + 流消息合并 | `apps/web/src/lib/agent-events/event-reducer.ts` | 当前以流事件为主；持久 transcript 合并尚未引入 |
| `client/lib/connection/*` | 多连接模式与重连矩阵 | 当前 Web 直接 EventSource | MVP 先保留简单直连；远程/加密/WS 复用属于后续 |

## 四、端到端消息流转对位

### yepanywhere 模式

`Web input -> SessionPage(handleSend) -> sessions API -> Supervisor -> Process.queue -> Provider -> subscriptions -> client merge/render`

### vibe_work 当前模式

`AgentDialogPanel submit -> POST /v1/sessions/:id/messages -> DialogProcess.queueMessage -> provider.run -> session-subscription SSE -> event-reducer -> panel render`

### 一致点

- server-owned process 思路一致。  
- session 粒度复用 provider external session id。  
- 采用 connected + replay + live 的基础顺序。  
- 单项目单浏览器接管机制已打通。

### 关键差异

1. Codex 执行形态已收敛：  
当前已切到 `codex app-server --listen stdio://` 常驻 JSON-RPC，与 yepanywhere 核心路径一致。

2. 连接层复杂度不同：  
yepanywhere 有 direct/WS/secure/relay 四种模式；我们当前仅本地 EventSource 直连。

3. 会话恢复数据源不同：  
yepanywhere 强调 persisted transcript + live/replay 多通道收敛；我们当前以 runtime replay 为主，persisted transcript 合并未完成。

4. 控制面能力不同：  
yepanywhere 的 deferred queue、approval、interrupt、context usage、tool transparency 更完整；我们当前是 MVP 子集。

## 五、对我们的实现约束（按 docs 结论收敛）

1. `agent-dialog` 要继续保持 `SessionSupervisor + DialogProcess` 为核心，不让 route 层处理 provider 细节。  
2. 订阅逻辑必须坚持 `subscribe -> connected -> replay -> live` 顺序，避免重连窗口丢事件。  
3. `externalSessionId` 必须在 process 层维护，provider 调用必须显式传递 resume 参数。  
4. busy 场景优先 server-side deferred queue，不把排队状态放在前端临时态。  
5. Web 侧会话 UI 应继续向 yepanywhere 的监督体验靠拢，但只落 MVP 必需能力。

## 六、建议的下一步拆解（从当前代码可直接推进）

1. 在 `apps/agent-dialog` 落地真实 `codex_app_server` provider（常驻子进程 + JSON-RPC）。  
2. 补齐 `interrupt`、`approval`、`deferred queue` 的完整路由和事件闭环。  
3. 在 `apps/web` 增强消息输入工具区：附件历史、`/` 工具菜单、模型切换与权限模式联动。  
4. 设计 transcript 持久化与合并策略，补上 `replay + persisted` 双通道收敛。  
5. 保持 control-plane 边界：只做项目/session/sandbox 生命周期，不代理运行期对话流。

## 七、与本仓库既有设计文档关系

- 本文是对位分析，服务于实现决策。  
- 具体接口与落地约束以以下文档为准：
  - `docs/superpowers/specs/2026-05-06-agent-dialog-implementation-design.md`
  - `docs/superpowers/specs/2026-05-06-web-react-shadcn-implementation-design.md`
  - `docs/superpowers/specs/2026-05-06-control-plane-implementation-design.md`
  - `docs/superpowers/plans/2026-05-07-vibe-work-mvp-execution-plan.md`

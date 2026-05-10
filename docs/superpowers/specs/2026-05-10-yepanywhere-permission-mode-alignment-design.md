# yepanywhere 权限模式对齐设计

日期：2026-05-10  
状态：待实施  
关联文档：
- `docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/research/2026-05-08-yepanywhere-server-client-mapping.md`

---

## 1. 背景

当前 `vibe_work` 的工作台底部已经有初版模式按钮，但与 yepanywhere 相比仍有几个明显差距：

1. 模式菜单更多是前端展示，尚未形成完整的 process 级运行时状态。
2. 模式切换缺少单独的后端接口与 SSE 同步语义。
3. `plan` / `acceptEdits` / `bypassPermissions` 的行为边界还没有完全落在 `agent-dialog` 后端审批逻辑中。
4. 新建 session 默认值、运行中切换、审批联动切换三条链路还没有统一。

用户要求：

> 这里如果 yepanywhere 已经有实现，就按 yepanywhere 的实现逻辑来。

因此，本设计以 yepanywhere 当前源码为基线，对齐其权限模式功能，而不是重新发明一套新的权限系统。

---

## 2. 目标

1. 对齐 yepanywhere 的 4 种权限模式枚举、语义和展示顺序。
2. 将权限模式定义为 `agent-dialog` 的 **process 级运行时状态**，而不是单纯前端状态。
3. 提供独立的模式切换接口和 SSE 同步事件。
4. 让新建 session 默认模式、运行中切换模式、审批时一键切换模式三条链路统一收敛。
5. 在 `Codex` 与 `Claude` 下复用同一套模式语义，由 `agent-dialog` 统一裁决工具审批。

---

## 3. 非目标

1. 本轮不设计复杂 RBAC 或团队权限体系。
2. 本轮不做多租户、成员角色、项目 ACL。
3. 本轮不把权限模式上升为 control-plane 的业务概念；control-plane 只负责创建/查询 session 与 sandbox 生命周期，不参与运行时 mode/model/thinking 切换。
4. 本轮不引入复杂 capability detector；仍采用 yepanywhere 风格的轻量 provider/session/process 事实。

---

## 4. yepanywhere 现状基线

本节只记录 yepanywhere 当前真实实现，不扩展推测。

### 4.1 前端入口

yepanywhere 的权限模式入口位于输入框下方工具栏：

1. `MessageInput`
2. `MessageInputToolbar`
3. `ModeSelector`

源码位置：

1. `packages/client/src/components/MessageInput.tsx`
2. `packages/client/src/components/MessageInputToolbar.tsx`
3. `packages/client/src/components/ModeSelector.tsx`

展示条件：

1. 必须提供 `onModeChange`
2. provider 必须声明 `supportsPermissionMode = true`

结论：

> 权限模式按钮是 provider capability 驱动显示的，不是固定写死在所有会话里。

### 4.2 模式枚举

yepanywhere 的模式固定为四种：

1. `default`
2. `acceptEdits`
3. `plan`
4. `bypassPermissions`

对应文案：

1. `Ask before edits`
2. `Edit automatically`
3. `Plan mode`
4. `Bypass permissions`

源码位置：

1. `packages/client/src/components/ModeSelector.tsx`
2. `packages/client/src/i18n/en.json`

### 4.3 运行时状态归属

yepanywhere 将权限模式保存为 `Process` 内部状态，而不是 session 静态配置。

关键字段：

1. `_permissionMode`
2. `_modeVersion`

源码位置：

1. `packages/server/src/supervisor/Process.ts`

模式切换方法：

1. `setPermissionMode(mode)`
2. `modeVersion++`
3. 发出 `mode-change` 事件

### 4.4 模式切换接口

yepanywhere 提供独立接口：

`PUT /api/sessions/:sessionId/mode`

请求体：

```json
{
  "mode": "acceptEdits"
}
```

响应体：

```json
{
  "permissionMode": "acceptEdits",
  "modeVersion": 3
}
```

源码位置：

1. `packages/server/src/routes/sessions.ts`

### 4.5 SSE 同步

yepanywhere 使用两类事件同步模式状态：

1. `connected`
2. `mode-change`

其中：

1. `connected` 用于重连或首次连接时恢复当前 mode
2. `mode-change` 用于运行中切换后广播同步

源码位置：

1. `packages/server/src/supervisor/types.ts`
2. `packages/client/src/hooks/useSession.ts`

### 4.6 工具审批裁决层

yepanywhere 并不把最终权限逻辑完全交给 provider，而是在 `Process.handleToolApproval()` 中统一处理。

源码位置：

1. `packages/server/src/supervisor/Process.ts`

结论：

> 权限模式的“真实语义”在后端审批层，不在前端按钮，也不完全在 Claude/Codex provider。

---

## 5. 四种模式的行为语义

本节使用 yepanywhere 的真实实现口径。

### 5.1 `default` / Ask before edits

行为：

1. 自动放行只读工具
2. 对修改型、执行型工具发起审批

自动放行的典型工具：

1. `Read`
2. `Glob`
3. `Grep`
4. `LSP`
5. `WebFetch`
6. `WebSearch`
7. `Task` / `Agent`
8. `TaskOutput`

产品语义：

> 不是“所有都问”，而是“写入前问”。

### 5.2 `acceptEdits` / Edit automatically

行为：

1. 自动放行只读工具
2. 自动放行文件编辑工具
3. 其它高风险操作仍可继续走审批

自动放行的典型编辑工具：

1. `Edit`
2. `Write`
3. `NotebookEdit`

产品语义：

> 允许 agent 自动改文件，但不等于完全跳过所有风险控制。

### 5.3 `plan` / Plan mode

行为：

1. 自动放行只读工具
2. 允许将计划写入计划目录
3. 对真正修改项目代码或执行动作的工具继续审批
4. `ExitPlanMode` 仍要求用户确认

yepanywhere 的特殊规则：

1. `Write` 写入 `.claude/plans/` 可自动放行

产品语义：

> 允许调研、读代码、写计划，不默认直接落代码实现。

### 5.4 `bypassPermissions` / Bypass permissions

行为：

1. 几乎自动放行全部工具
2. 但交互型工具仍不自动通过

yepanywhere 保留的交互例外：

1. `AskUserQuestion`
2. `ExitPlanMode`

产品语义：

> 这是最接近全自动的模式，但依然保留必要的人机交互边界。

---

## 6. 前端设计

### 6.1 入口位置

沿用当前工作台输入区下方工具栏的位置，与 yepanywhere 一致：

1. 左下角第一按钮
2. 与附件、thinking、语音、slash command 同级

`vibe_work` 对应落点：

1. `apps/web/src/components/chat/*`
2. `apps/web/src/components/chat/agent-dialog-panel.tsx`
3. 如有输入栏子组件，应抽出独立 `ModeSelector`

### 6.2 展示结构

桌面端：

1. 下拉菜单
2. 左侧彩色圆点
3. 当前项右侧勾选

移动端：

1. bottom sheet

模式顺序固定：

1. `default`
2. `acceptEdits`
3. `plan`
4. `bypassPermissions`

可选附加项：

1. `hold` 软暂停模式

说明：

> `hold` 不是权限模式本身，而是会话运行状态控制；可以像 yepanywhere 一样在菜单顶部展示，但要与 permission mode 分割。

### 6.3 显示条件

仅当 provider 声明支持时显示：

1. `supportsPermissionMode = true`

不支持时：

1. 按钮隐藏
2. 不保留空位

### 6.4 本地状态

前端需保留 yepanywhere 同款的双状态设计：

1. `localMode`
2. `serverMode`
3. `modeVersion`

职责：

1. `localMode` 提供即时 UI 反馈
2. `serverMode` 表示服务端已确认值
3. `modeVersion` 防止旧状态覆盖新状态

---

## 7. 后端接口设计

### 7.1 创建 / 恢复 session

在创建或恢复 session 时，允许携带初始 mode。

建议本项目接口：

`POST /projects/{projectId}/session`

请求体新增：

```json
{
  "message": "你好",
  "mode": "default"
}
```

响应体补齐：

```json
{
  "projectId": "project_xxx",
  "sessionId": "as_xxx",
  "permissionMode": "default",
  "modeVersion": 0
}
```

### 7.2 运行中切换模式

运行时切换直接调用 sandbox 内 `agent-dialog` 浏览器 API：

`PUT /v1/sessions/{agentDialogSessionId}/mode`

请求体：

```json
{
  "mode": "acceptEdits"
}
```

响应体：

```json
{
  "permissionMode": "acceptEdits",
  "modeVersion": 1
}
```

说明：

1. 只切 mode
2. 不发送消息
3. 不重建 session
4. Web 直接调用 `agent-dialog`，不经过 `control-plane`

说明：

1. 只切 mode
2. 不发送消息
3. 不重建 session

### 7.3 审批响应联动切换

保留 yepanywhere 的 `approve_accept_edits` 语义。

建议本项目的审批响应：

```json
{
  "requestId": "req_xxx",
  "response": "approve_accept_edits"
}
```

后端行为：

1. 先批准当前请求
2. 再将 process mode 切换到 `acceptEdits`

这是提升体验的关键交互，建议直接实现。

---

## 8. SSE / 事件同步设计

### 8.1 `connected`

首次连接或重连时，`agent-dialog` 应补齐当前 mode 状态：

```json
{
  "eventType": "connected",
  "state": "idle",
  "permissionMode": "default",
  "modeVersion": 0,
  "provider": "claude",
  "model": "sonnet"
}
```

用途：

1. 页面刷新恢复状态
2. agent-dialog 重启恢复状态
3. 多浏览器重连恢复状态

### 8.2 `mode-change`

运行中切换模式时广播：

```json
{
  "eventType": "mode-change",
  "permissionMode": "plan",
  "modeVersion": 2
}
```

用途：

1. 多窗口同步
2. 当前页面状态确认

### 8.3 前端应用规则

只有当：

1. 新事件的 `modeVersion >= 当前 lastKnownModeVersion`

才应用更新。

这样可避免：

1. 旧连接回放覆盖新状态
2. 多端切换造成状态抖动

---

## 9. `agent-dialog` 侧落点设计

### 9.1 状态归属

权限模式应归属 `agent-dialog` session process：

1. 当前项目唯一活跃 session process
2. process 持有 `permissionMode`
3. process 持有 `modeVersion`

### 9.2 工具审批裁决

模式行为统一放在 `agent-dialog` 的工具审批入口中处理，而不是分散到各 provider。

原因：

1. `Codex` 和 `Claude` 需要共用同一语义
2. 前端只需要理解一套模式
3. 审批策略不依赖某个 provider SDK 的私有行为

### 9.3 provider 接入策略

provider 接口只接收 mode 作为输入条件：

1. `default`
2. `acceptEdits`
3. `plan`
4. `bypassPermissions`

但最终“是否放行工具”由 `agent-dialog` 自身裁决。

`bypassPermissions` 的处理建议直接参考 yepanywhere：

1. provider 侧尽量传较保守值
2. 真正 bypass 逻辑在本地审批层实现

---

## 10. `control-plane` 侧职责

`control-plane` 不负责解释权限模式的具体语义，也不负责运行时设置切换，只负责：

1. 创建 / 恢复项目 session
2. 返回 sandbox 与 `agent-dialog` 连接信息
3. 管理 sandbox 生命周期与项目级元数据

不建议：

1. 在 `control-plane` 自己再复制一份工具审批逻辑
2. 在 `control-plane` 解析每种 mode 对哪些工具生效
3. 为 `mode / model / thinking` 额外包装运行时转发 API

结论：

> 权限模式语义归 `agent-dialog`，运行时切换由 Web 直连 `agent-dialog`。

---

## 11. 默认值设计

参考 yepanywhere 的 `newSessionDefaults` 机制，本项目建议支持保存默认值：

1. 默认 provider
2. 默认 model
3. 默认 permission mode

保存位置可先放在 Web 本地或 control-plane 设置接口中，后续再统一。

第一阶段建议：

1. 先做项目级固定 provider
2. 再做会话页内 mode 持久化
3. 最后补“设为默认”按钮

这样能控制范围，不影响当前主线实现。

---

## 12. 我们项目的实现建议

### 12.1 第一阶段必须实现

1. 4 种模式枚举
2. 工作台工具栏下拉菜单
3. `PUT session/mode` 接口
4. process 持有 `permissionMode + modeVersion`
5. `connected` / `mode-change` SSE
6. 后端按 mode 执行统一工具审批
7. `approve_accept_edits`

### 12.2 第二阶段可选补充

1. `hold` 软暂停
2. 新建 session 默认 mode
3. “设为默认”按钮
4. Process 详情页展示当前 permission mode

---

## 13. yepanywhere 对位表

| yepanywhere | 作用 | `vibe_work` 对应实现 |
|---|---|---|
| `ModeSelector.tsx` | 模式菜单 UI | `apps/web` 聊天输入工具栏模式选择器 |
| `useSession.ts` | mode 同步、modeVersion 应用 | `apps/web` session hook / SSE reducer |
| `PUT /api/sessions/:sessionId/mode` | 运行中切模式 | Web 直连 `agent-dialog` runtime API |
| `Process._permissionMode` | process 级状态 | `apps/agent-dialog` session runtime state |
| `Process.handleToolApproval()` | 真实审批策略 | `apps/agent-dialog` provider 统一审批入口 |
| `approve_accept_edits` | 审批后切自动编辑 | `apps/web` 审批面板 + `agent-dialog` 审批响应 |
| `newSessionDefaults.permissionMode` | 默认模式保存 | 后续作为二阶段增强 |

---

## 14. 验收标准

满足以下条件，视为本设计落地完成：

1. Web 工具栏出现 yepanywhere 同款 4 模式菜单；
2. 切换模式不需要发送消息，可独立生效；
3. mode 为 process 级状态，并带 `modeVersion`；
4. 页面刷新或重连后 mode 能恢复；
5. `Codex` 与 `Claude` 共用同一套模式语义；
6. `approve_accept_edits` 可用；
7. `plan` 模式下读可放行、写默认不落地实现；
8. `bypassPermissions` 仍保留必要交互边界。

---

## 15. 后续执行建议

下一步建议单独写一份实施计划，顺序如下：

1. 先做 `agent-dialog` 的 process mode 状态与审批逻辑；
2. 再做 `web` 的 ModeSelector、runtime API 对接与 SSE 同步；
3. 最后补 `approve_accept_edits` 和默认值。

这样每一步都能单独验证，不会把 UI、API、审批逻辑搅在一起。

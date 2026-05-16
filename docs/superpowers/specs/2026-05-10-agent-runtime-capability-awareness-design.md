# Agent Runtime 轻量能力对齐设计

日期：2026-05-10  
状态：待实施  
关联文档：
- `docs/superpowers/specs/2026-05-09-agent-dialog-web-yepanywhere-message-block-backfill-design.md`
- `docs/superpowers/specs/2026-05-10-sandbox-runtime-three-mode-unification-design.md`
- `docs/research/2026-05-08-yepanywhere-server-client-mapping.md`

---

## 1. 背景

当前 `agent-dialog` 已经能驱动 `Codex` 和 `Claude` 完成基础对话、工具调用和消息块渲染，但在“当前环境到底支持什么”这件事上，表达仍然不稳定。

典型现象：

1. Claude 会在某些场景下保守回答“当前环境禁止联网搜索和 gh 命令”。
2. Web 工作台没有稳定展示 provider / session / process 三层运行时事实。
3. `Codex` 和 `Claude` 在同一环境下，对可用能力的判断不够一致。

用户希望：

> 不要上复杂的 `Runtime Capability Model`，而是直接采用 yepanywhere 现在的轻量方式。

本设计据此收敛范围。

---

## 2. 目标

1. 采用 yepanywhere 的轻量能力表达方式，不新增复杂的统一 `Runtime Capability Model`。
2. 保留并补齐三层已有事实：
   - provider 静态能力；
   - session 运行时事实；
   - process 运行时事实。
3. 让 `Codex` 和 `Claude` 在认证状态、模型、上下文、commands、process 展示上尽量对齐。
4. `authenticated` 先按 yepanywhere 的粗粒度方式处理：CLI / SDK 可用即视为可认证。
5. 优先解决“事实没有稳定下发与展示”的问题，而不是一次性解决所有工具级误判。

---

## 3. 非目标

1. 本轮不实现完整权限系统或 RBAC。
2. 本轮不接入真正的租户隔离或组织级策略中心。
3. 本轮不做复杂的统一 capability center。
4. 本轮不做 `gh` / `curl` / `WebSearch` 的细粒度统一探测矩阵。
5. 本轮不改变 control-plane 与 `agent-dialog` 的边界。

---

## 4. yepanywhere 现状基线

为了避免误解 yepanywhere 的现状，先明确它当前实际上是怎样做的。

## 4.1 Provider 层

yepanywhere 通过 `/api/providers` 返回 provider 基础信息：

1. `installed`
2. `authenticated`
3. `enabled`
4. `models`
5. `supportsPermissionMode`
6. `supportsThinkingToggle`
7. `supportsSlashCommands`

对应实现：

1. `packages/server/src/routes/providers.ts`
2. `packages/server/src/sdk/providers/types.ts`
3. `packages/client/src/hooks/useProviders.ts`

注意：

> yepanywhere 的 `authenticated` 是粗粒度 provider 级状态，不代表 `gh`、`curl`、`WebSearch` 等具体工具的逐项可用性。

例如当前 `Claude` / `Codex` 的 `getAuthStatus()` 基本是“CLI 在 -> authenticated=true”。

## 4.2 Session 层

yepanywhere session 会补充运行时事实，例如：

1. `pendingInputRequest`
2. `slashCommands`
3. `contextUsage`
4. `model`
5. `ownership`

对应实现：

1. `packages/client/src/api/client.ts`
2. `packages/client/src/hooks/useSession.ts`
3. `packages/client/src/pages/SessionPage.tsx`

## 4.3 Process 层

yepanywhere process 视角会补充：

1. `sandboxPolicy`
2. `approvalPolicy`
3. `provider`
4. `model`
5. `contextUsage`

对应实现：

1. `packages/server/src/routes/processes.ts`
2. `packages/client/src/components/ProcessInfoModal.tsx`

## 4.4 动态能力发现

yepanywhere 已做的动态部分主要是：

1. Claude 运行中通过 SDK 获取 `supportedCommands()`
2. session init / metadata 返回 `slashCommands`
3. contextUsage 从 provider 真值提取，而不是纯前端估算

对应实现：

1. `packages/server/src/sdk/providers/claude.ts`
2. `packages/server/src/sessions/reader.ts`
3. `packages/server/src/sessions/codex-reader.ts`
4. `packages/server/src/sdk/providers/codex.ts`

## 4.5 结论

yepanywhere 的能力表达本质上是：

1. provider 静态能力；
2. session 运行时事实；
3. process 运行时事实；
4. 动态 commands / context；

而不是一个额外的统一 capability aggregation 层。

本项目这一轮就直接采用这个思路。

---

## 5. 本项目采用的轻量能力分层

## 5.1 Provider 层

沿用 yepanywhere 的轻量 provider 信息：

1. `installed`
2. `authenticated`
3. `enabled`
4. `models`
5. `supportsPermissionMode`
6. `supportsThinkingToggle`
7. `supportsSlashCommands`

这里的 `authenticated` 先保持粗粒度定义，不去追求工具级精确判断。

## 5.2 Session 层

通过 `connected` / `session.state` / `status` 下发：

1. `model`
2. `permissionMode`
3. `slashCommands`
4. `context`
5. `processState`

## 5.3 Process 层

通过工作台运行态和详情视图展示：

1. `provider`
2. `runnerMode`
3. `sandboxPolicy`
4. `approvalPolicy`
5. preview 状态

---

## 6. session 生命周期中的事实注入

## 6.1 创建 / 恢复 session

在 `POST /projects/{projectId}/session` 完成后：

1. 建立 provider 基础信息；
2. 初始化 session defaults；
3. 如果 provider 支持动态 commands / model / context，则补齐；
4. 通过 `connected` 或 `session.state` 返回给前端。

## 6.2 发消息前

provider 执行前只消费当前 session 已有事实，例如：

1. 当前 model
2. 当前 permissionMode
3. 当前 slashCommands
4. 当前上下文占用
5. 当前 runnerMode

不在这一轮加入复杂 capability prompt。

## 6.3 运行中更新

当下列事实变化时继续通过 `status` 推送：

1. provider 返回新的 context usage；
2. provider 返回新的 slashCommands；
3. processState 变化；
4. preview 状态变化。

---

## 7. 协议设计

## 7.1 status

`status` 继续承载轻量运行时事实：

```json
{
  "model": "gpt-5.5",
  "permissionMode": "acceptEdits",
  "slashCommands": ["/help", "/model"],
  "processState": "running",
  "context": {
    "usedTokens": 1200,
    "totalTokens": 258000,
    "remainingTokens": 256800,
    "remainingPercent": 99,
    "source": "provider"
  }
}
```

## 7.2 connected / session.state

首次连接返回基础快照：

```json
{
  "snapshot": {
    "processState": "idle",
    "defaults": {
      "model": "gpt-5.5",
      "permissionMode": "acceptEdits"
    }
  }
}
```

这样 Web 首屏就能恢复当前 session 的关键事实。

---

## 8. Web 展示设计

## 8.1 展示目标

Web 不展示一个复杂“能力矩阵”，而是展示当前最有用的运行时事实。

## 8.2 第一版展示

放在对话区域底部工具栏附近或详情弹层中，展示：

1. 当前 provider
2. 当前 model
3. 当前 permission mode
4. 当前 context 百分比
5. slash commands 是否可用

## 8.3 详情展示

在运行态详情里补齐：

1. provider
2. runnerMode
3. processState
4. sandbox policy
5. approval policy
6. context usage

---

## 9. Provider 行为约束

## 9.1 Claude / Codex

两类 provider 不新增复杂能力探测，只保证：

1. 能稳定消费当前 session 的 model / permissionMode / commands / context；
2. 不凭空构造比当前事实更多的“禁止/允许”判断；
3. 如果实际工具执行失败，由真实错误结果回显。

## 9.2 失败表达

例如：

1. `gh` 命令不存在 -> 直接显示真实命令失败结果
2. `gh auth` 未登录 -> 直接显示真实命令失败结果
3. 网络不可达 -> 直接显示真实请求失败结果

也就是说，这一轮优先做到“不要虚构禁止理由”，而不是“预先知道所有理由”。

---

## 10. 落地模块

## 10.1 `apps/agent-dialog`

需要补齐：

1. provider 基础状态下发；
2. session defaults 恢复；
3. `status.context` 真值；
4. `slashCommands` 稳定下发；
5. processState 稳定下发。

## 10.2 `apps/web`

需要补齐：

1. reducer 接收 provider / session / process 事实；
2. 工具栏和详情视图展示这些事实；
3. 不再把未声明事实渲染成“禁止”。

## 10.3 `docs`

同步更新：

1. 协议文档；
2. runbook；
3. yepanywhere 对位说明。

---

## 11. fakeSandbox / openSandbox 三模式对齐

三模式不引入新的 capability center，而是统一走这三层事实：

1. provider 层
2. session 层
3. process 层

差异只体现在底层事实来源不同：

1. `fakeSandbox`：宿主机本地 provider / process
2. `openSandbox`：sandbox 内 provider / process

Web 不关心来源，只消费统一结构。

---

## 12. 验收标准

1. Claude / Codex 都能收到一致的 provider / session / process 事实。
2. Web 能展示当前 session 的关键运行时事实。
3. transcript 中可看到 `status` 的 model / context / process state。
4. slash commands 在支持的 provider 下能稳定出现。
5. fakeSandbox 与 openSandbox 模式下都能复用这套轻量结构。

---

## 13. 风险与取舍

1. **风险：事实过粗**
   - 取舍：先接受 yepanywhere 的粗粒度表达，后续按真实问题再加点状探测。

2. **风险：前端误把 authenticated 理解成所有工具都能用**
   - 取舍：UI 文案明确这是 provider 级状态，不宣称工具级保证。

3. **风险：Claude 仍偶发保守拒绝**
   - 取舍：这一轮先保证事实稳定下发和展示，后续再视情况决定是否加小范围探测。

---

## 14. 结论

本项目这一轮不再推进复杂的统一 `Runtime Capability Model`。

直接采用 yepanywhere 的轻量路线：

1. provider 静态能力；
2. session 运行时事实；
3. process 运行时事实；
4. Web 稳定展示；
5. provider 稳定消费。

这样范围更小，也更符合当前项目阶段。 

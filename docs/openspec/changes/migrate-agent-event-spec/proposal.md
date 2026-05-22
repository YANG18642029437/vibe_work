# 迁移 AgentEvent 规格

## 背景

`docs/protocols/agent-event.md` 记录了 `agent-dialog` 与 Web 之间最核心的事件契约。文档治理已经规定新的稳定能力事实和跨模块协议优先沉淀到 `docs/openspec/specs/`，因此需要把 `AgentEvent` 从存量协议入口迁入 OpenSpec。

## 目标

- 新增 `docs/openspec/specs/agent-event/spec.md`，作为 `AgentEvent` 当前事实入口。
- 将原 `docs/protocols/agent-event.md` 收敛为迁移说明和跳转入口。
- 更新模块文档、Provider 接入指南、协议索引和历史索引中的当前事实引用。

## 非目标

- 本次不修改源码。
- 本次不改变事件类型、payload 字段或 reducer 行为。
- 本次不删除 `docs/protocols/` 目录。

# 迁移 AgentEvent 规格设计

## 设计

本次迁移采用“事实入口迁移，不改变协议语义”的方式：

1. 在 `docs/openspec/specs/agent-event/spec.md` 中保留原协议的事件列表、payload 约束、修改规则和测试入口。
2. 按 OpenSpec 风格补充中文 `需求` / `场景`，让后续协议变更可以直接在 spec 中表达验收语义。
3. 把 `docs/protocols/agent-event.md` 改为迁移 stub，避免旧路径误导后续维护者。
4. 更新当前事实索引和模块导航，历史 spec/plan 中的旧路径暂不回写。

## 语言约束

- OpenSpec 文档正文默认使用中文。
- API 路径、TypeScript 类型、字段名、事件 type、配置键名、命令和专有名词可以保留英文。
- 新增需求和场景使用 `需求`、`场景`、`当前事实来源`、`修改规则` 等中文标题。

## 边界

- 本次只迁移文档入口，不调整 `AgentEventEnvelope`、事件 type 或 payload。
- 如果迁移过程中发现源码与旧协议不一致，应优先标记为后续校验任务，不在本次顺手改源码。
- `docs/protocols/` 继续作为未迁移协议的存量入口。

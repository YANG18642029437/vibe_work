# 迁移 Session Runtime 规格设计

## 迁移方式

`docs/openspec/specs/session-runtime/spec.md` 采用 OpenSpec 能力规格结构，包含：

- 作用：能力目标和边界。
- 当前事实来源：相关源码、类型和路由入口。
- 需求：以“系统必须”表述稳定行为。
- API：control-plane 和 agent-dialog 的关键接口。
- State：关键 view、permission mode、model、transcript 状态。
- 修改规则：后续修改时必须同步的文件和测试。

原 `docs/protocols/session-runtime.md` 不再维护完整正文，只保留迁移说明、当前事实入口和短摘要，避免协议真相分叉。

## 语言约束

OpenSpec 文档正文使用中文；API 路径、字段名、配置键、命令、类型名和专有名词可以保留英文。

## 边界

本次只迁移文档事实，不改变实际 API、字段或运行行为。`docs/runbooks/` 继续保留运行和 smoke 验收入口。

# 引入 OpenSpec 文档治理设计

## 目录边界

```text
docs/openspec/specs/       当前能力事实和跨模块协议
docs/openspec/changes/     单次变更过程
docs/runbooks/             运行、smoke 和排查入口
docs/modules/              模块入口和代码边界
docs/superpowers/          历史设计和历史计划
docs/protocols/            迁移前的存量协议入口
```

## 写入规则

新需求、新协议和较大改造不再写入 `docs/superpowers/specs/` 或 `docs/superpowers/plans/`，而是先创建 `docs/openspec/changes/<change-id>/`。

当变更完成并通过验证后，将稳定事实同步到 `docs/openspec/specs/<capability>/spec.md`。如果能力涉及运行或 smoke 步骤，继续同步 `docs/runbooks/`。

## 迁移策略

第一阶段只建立治理入口和索引，不搬动存量协议正文。后续每次修改某个协议时，将对应 `docs/protocols/<name>.md` 的当前事实整理到 `docs/openspec/specs/<name>/spec.md`。

当全部协议迁移完成后，`docs/protocols/README.md` 改为归档说明，或删除 `docs/protocols/`。

## 事实优先级

1. 源码、测试和可运行验证。
2. `docs/openspec/specs/*`、`docs/modules/*`、`docs/runbooks/*`。
3. 迁移完成前的 `docs/protocols/*`。
4. 历史 `docs/superpowers/*`、`docs/summaries/*`、`docs/handover/*`。


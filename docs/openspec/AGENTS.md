# docs/openspec — AGENTS.md

## 作用

`docs/openspec/` 是 `vibe_work` 的新增文档治理入口，用于替代继续向 `docs/superpowers/specs/` 和 `docs/superpowers/plans/` 追加普通设计/计划文档。

## 工作规则

- 新需求、新协议、新较大改造统一创建 `docs/openspec/changes/<change-id>/`。
- `change-id` 使用英文 kebab-case，表达意图，例如 `add-workspace-search`、`introduce-openspec-doc-governance`。
- 每个 change 至少包含：
  - `proposal.md`：为什么要改、改什么、不改什么。
  - `design.md`：方案、边界、数据/协议影响和迁移策略。
  - `tasks.md`：可执行任务清单和验收方式。
- 稳定能力事实写入 `docs/openspec/specs/<capability>/spec.md`。
- 运行、smoke、排查继续写入 `docs/runbooks/`。
- `docs/protocols/` 只作为迁移前的存量协议入口；新协议优先写入 `docs/openspec/specs/`。
- `docs/superpowers/specs/` 和 `docs/superpowers/plans/` 只读保留为历史背景，不再新增普通设计和实施计划。

## Spec 写法

每个 `spec.md` 优先记录当前事实：

```md
# <capability> Spec

## Purpose

## Requirements

### Requirement: <name>
The system SHALL ...

#### Scenario: <case>
- WHEN ...
- THEN ...

## API

## Events

## State
```

字段、API、事件和状态应来自源码、测试或已完成变更；不确定内容标记为 `Needs verification`。


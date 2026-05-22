# 引入 OpenSpec 文档治理

## 背景

`docs/superpowers/specs/` 和 `docs/superpowers/plans/` 已经积累大量按日期命名的历史设计与实施计划。它们保留了有价值的上下文，但继续追加会让当前事实、目标态和历史方案混在一起，增加 AI 和开发者的阅读成本。

## 目标

- 新增 `docs/openspec/` 作为后续需求、协议和能力规格的治理入口。
- 冻结 `docs/superpowers/specs/` 与 `docs/superpowers/plans/`，将其定位为历史背景。
- 保留 `docs/runbooks/` 作为运行、smoke 和排查入口。
- 将 `docs/protocols/` 逐步迁入 `docs/openspec/specs/`，避免长期维护两套协议事实。

## 非目标

- 本次不删除历史 spec/plan 文件。
- 本次不一次性迁移全部 `docs/protocols/*.md`。
- 本次不把 `docs/runbooks/` 并入 OpenSpec。
- 本次不修改业务代码。


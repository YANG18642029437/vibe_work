# OpenSpec 文档治理

`docs/openspec/` 用于管理 `vibe_work` 的能力规格和单次变更过程。它接管新增设计和计划入口，避免继续在 `docs/superpowers/specs/` 与 `docs/superpowers/plans/` 中按日期堆叠文档。

## 目录

```text
docs/openspec/
├── README.md
├── project.md
├── AGENTS.md
├── specs/
└── changes/
    └── archive/
```

## 使用规则

- `specs/`：当前能力事实和跨模块协议的长期入口。后续从 `docs/protocols/` 逐步迁入。
- `changes/<change-id>/`：一次新需求、改造或协议变化的施工区，包含 `proposal.md`、`design.md` 和 `tasks.md`。
- `changes/archive/`：完成并沉淀后的历史 change。
- `docs/runbooks/` 暂时保留为运行、smoke 和排查入口，不并入 OpenSpec。
- `docs/superpowers/specs/` 与 `docs/superpowers/plans/` 自 2026-05-22 起冻结为历史背景，不再新增普通设计和实施计划。


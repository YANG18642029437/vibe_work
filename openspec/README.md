# OpenSpec 文档治理

`openspec/` 是 `vibe_work` 的 OpenSpec CLI 工作区，用于管理稳定能力规格和单次变更过程。

## 目录

```text
openspec/
├── config.yaml
├── README.md
├── AGENTS.md
├── project.md
├── specs/
└── changes/
    └── archive/
```

## 使用规则

- `specs/`：当前能力事实和跨模块协议的长期入口。
- `changes/<change-id>/`：一次新需求、改造或协议变化的施工区，按 OpenSpec CLI schema 生成 proposal、design、specs 和 tasks。
- `changes/archive/`：完成并归档后的历史 change。
- `docs/runbooks/` 保留为运行、smoke 和排查入口。
- `docs/protocols/` 仅保留迁移前存量协议和旧入口跳转。
- `docs/superpowers/specs/` 与 `docs/superpowers/plans/` 冻结为历史背景。

常用命令：

```bash
openspec list
openspec list --specs
openspec validate --all --strict --no-interactive
openspec archive <change-id> --yes
```

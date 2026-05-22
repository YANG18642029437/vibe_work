# Changes

`docs/openspec/changes/` 记录单次需求、改造或协议变化的过程文档。

## 创建规则

每个 change 使用英文 kebab-case 命名：

```text
docs/openspec/changes/<change-id>/
├── proposal.md
├── design.md
└── tasks.md
```

## 完成规则

完成后将稳定事实同步到：

- `docs/openspec/specs/<capability>/spec.md`
- 相关 `docs/modules/<module-id>/`
- 必要的 `docs/runbooks/`
- `docs/.ai/doc-index.yaml`

完成后的 change 可以移动到 `docs/openspec/changes/archive/`。


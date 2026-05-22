# Changes

`openspec/changes/` 记录单次需求、改造或协议变化的过程文档。该目录由 OpenSpec CLI 管理。

## 常用命令

```bash
openspec new change <change-id>
openspec status --change <change-id>
openspec validate <change-id> --strict --no-interactive
openspec archive <change-id> --yes
```

## 规则

- 新需求、新协议和较大改造先创建 change。
- 完成后通过 `openspec archive` 将 delta specs 合并到 `openspec/specs/`。
- 已完成 change 保存在 `openspec/changes/archive/`。
- 文档正文使用中文；OpenSpec 结构标题按 CLI 要求保留英文。

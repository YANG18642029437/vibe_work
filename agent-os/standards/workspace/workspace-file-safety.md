# Workspace File Safety

agent-dialog workspace 文件 API 只接受 workspace 相对路径。

- 拒绝绝对路径、Windows drive path、空字节和 `..` 逃逸。
- 默认隐藏 `.git`、`node_modules`、`.agent-state`；`showHidden/includeHidden=true` 才允许部分隐藏路径可见。
- `.git/` 永远不可作为普通文件浏览或 mutation 目标。
- Web 和 agent-dialog mutation 都禁止修改 `.agent-state` 与 `.skills`。
- 文本写入最大 512 KiB；预览/读取默认最大 256 KiB。
- 文件列表默认懒加载一层，避免递归展开 `node_modules`、`dist`、`build`。
- mutation 成功后必须产生可观测变更，并刷新 files/changes。

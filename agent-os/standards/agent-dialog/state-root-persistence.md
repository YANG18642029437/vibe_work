# Agent-dialog StateRoot Persistence

所有 session 运行时状态写入 `stateRoot`，默认是 `<workspacePath>/.agent-state`。

```text
.agent-state/
  history/
  runtime-configs/
  uploads/
  pending-approvals.json
```

- transcript 使用 chunked history：`history/index.json` + `history/chunks/*.jsonl`。
- transcript 默认页大小 80，最大 200；Web 不应全量加载历史。
- runtime config 以 `configType + configData.configKey` 去重。
- runtime config 有明文 secret 时写入 `runtime-configs/secrets/`，否则写入 `runtime-configs/safe/`。
- 写 state 文件使用原子写入：先 `.tmp`，再 rename。
- `stateRoot` 跟 workspace 使用同一持久化边界，sandbox 重建后应可恢复 session/runtime config。

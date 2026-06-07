# Agent-dialog Session And Provider Boundary

`agent-dialog` 分三层：session supervisor、dialog process、provider adapter。

```text
SessionSupervisor -> DialogProcess -> ProviderAdapter
```

- `SessionSupervisor` 负责创建/恢复 session、metadata 查询、process 查找。
- `DialogProcess` 负责 run 队列、审批、interrupt、mode/model、event seq、transcript 和 runtime state。
- `ProviderAdapter.run()` 只产 `Omit<AgentEventEnvelope, "seq">`，不能直接分配 `seq`。
- Provider 私有事件必须在 provider 内归一化为 `AgentEvent`，不能直接泄漏给 Web。
- 当前 provider/runner mode 固定为：`codex/codex_app_server`、`claude/claude_sdk`、`fake/fake`。
- `restore_or_create` 只能从 `stateRoot` 恢复同项目或指定 session，不能跨项目误复用。

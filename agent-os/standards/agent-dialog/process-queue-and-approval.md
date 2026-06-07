# Agent-dialog Process Queue And Approval

同一 session 内 provider run 串行执行；新消息进入队列。

```text
idle -> queued -> running -> waiting_approval -> completed/failed/interrupted
```

- active run 不能通过 queue delete 取消；必须调用 interrupt。
- 删除 queued run 成功返回 cancelled；找不到返回 `RUN_NOT_FOUND`；删除 active run 返回 `ACTIVE_RUN_REQUIRES_INTERRUPT`。
- 每次 queue 状态变化都广播 `queue_changed`。
- `permissionMode` 只允许 `default`、`acceptEdits`、`plan`、`bypassPermissions`。
- `approve_accept_edits` 表示批准当前审批并切换到 `acceptEdits`。
- `acceptEdits` 只可自动批准文件修改类审批；命令执行等高风险审批仍应保守处理。

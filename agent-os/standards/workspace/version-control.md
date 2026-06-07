# Workspace Version Control

Git 实时状态来自 sandbox workspace，control-plane 不保存 branch、HEAD 或 dirty 状态。

- 版本控制入口依赖 `vibe-work-git-governance` Skill。
- Web 只做 ensure/status/diff/log 展示和 remote runtime config 编辑。
- Web 不直接执行 commit、push、pull、branch、merge、rebase 或冲突解决。
- commit/push 类动作通过当前 Agent Dialog 消息交给 AI 按 Skill 执行。
- Git remote 和 credential 写入 agent-dialog runtime config；用户手动同步时才回调 control-plane。
- 普通 AI run 完成后，如安装 Git Governance 且 workspace 有变更，agent-dialog 自动排队内部治理消息；治理消息不能再次触发治理循环。

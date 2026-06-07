# Workspace Runtime Instructions

平台运行时提示写入 `.agent-state`，不要改用户项目根规则文件。

```text
.agent-state/agent-instructions/workspace-system-prompt.md
.agent-state/agent-instructions/manifest.json
```

- agent-dialog 不写用户已有 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml` 或 `.claude/`。
- system prompt 只描述运行时 Skill 使用方式和安全边界。
- prompt 内容不能保存密钥、Token、Cookie 或长期下载地址。
- 安装 Skill 后同步两类 runtime config：
  - `skill.installation`
  - `agent.system_prompt`
- callback disabled 时 sync 状态写 `disabled`；失败写 `failed` 和 `lastSyncError`。
- AI 需要本地 Skill 时，先读 `.skills/index.yml`，再读对应 `entryPath`。

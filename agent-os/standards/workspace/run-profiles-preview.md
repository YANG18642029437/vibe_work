# Run Profiles And Preview

预览能力依赖 `vibe-work-workspace-preview` Skill。

```text
.agent-state/run-profiles/index.json
.agent-state/run-profiles/runtime-state.json
```

- 未安装 Skill 时，不展示预览工具，不自动启动 `autoRestart`，不触发 `watchChanges` 验证提示。
- Web 点击预览入口打开“预览设置”，不要静默启动项目。
- Web 不直接执行命令，只调用 agent-dialog run-profile API 或发送当前会话消息。
- `index.json` 是用户和 AI 共同维护的配置事实。
- `runtime-state.json` 是 agent-dialog 写入的运行事实，包含状态、PID、URL 和日志。
- Run Profile `cwd` 必须限制在 workspace 内，secret 不写入仓库或普通明文字段。

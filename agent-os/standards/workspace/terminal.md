# Workspace Terminal

Terminal 是 workspace 工具能力，不属于 Codex/Claude provider tool call。

- control-plane 不代理 terminal WebSocket，也不读取命令或输出。
- 第一版每个 agent-dialog session 只有一个 terminal session。
- 重复创建 terminal 时，如果已有 running terminal，返回同一个 terminal。
- terminal `cwd` 必须位于 workspace root 内。
- 底部终端和放大 terminal tab 共享同一个 shell、buffer 和 WebSocket 状态。
- 关闭 terminal tab 只退出放大视图；只有用户点击关闭终端才杀 shell。
- terminal 输出只保留最近缓存，默认不持久化到 `.agent-state`。

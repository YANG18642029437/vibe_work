# Workspace Terminal 协议

日期：2026-05-13  
状态：当前事实

## 作用

Workspace Terminal 协议定义 Web 如何直连 sandbox 内 `agent-dialog` 创建和使用交互式 shell。终端是 workspace 工具能力，不属于 Codex / Claude provider 的 tool call。

## 边界

- `agent-dialog` 负责 terminal session、shell process、输入输出流、resize 和关闭。
- `web` 负责底部终端 dock、放大 terminal tab、xterm.js 渲染、输入、清屏和关闭操作。
- `control-plane` 不代理 terminal WebSocket，也不读取命令或输出。
- 第一版每个 `agent-dialog` session 只有一个 terminal session。
- 底部终端是主入口；工具总览里的终端入口只打开同一个终端的放大视图，不创建第二个 shell。

## API

### 创建 terminal

`POST /v1/sessions/:sessionId/terminals`

请求：

```json
{
  "cwd": "/workspace/projects/project_123",
  "cols": 120,
  "rows": 30,
  "shell": "default"
}
```

响应：

```json
{
  "terminalId": "term_abc",
  "cwd": "/workspace/projects/project_123",
  "status": "running",
  "webSocketUrl": "/v1/sessions/adlg_123/terminals/term_abc/ws"
}
```

规则：

1. `cwd` 为空时使用当前 workspace root。
2. `cwd` 必须位于 workspace root 内。
3. 如果当前 session 已有运行中的 terminal，重复创建会返回同一个 terminal。
4. 第一版只允许 `shell=default`。

### WebSocket

`GET /v1/sessions/:sessionId/terminals/:terminalId/ws`

客户端帧：

```ts
type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" };
```

服务端帧：

```ts
type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: "running" | "exited" | "killed" | "failed"; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" };
```

行为：

1. WebSocket 连接后服务端先发送 `ready`。
2. 如果 terminal 有最近输出缓存，服务端随后发送一条 `data`。
3. xterm.js 输入通过 `input` 写入 shell。
4. 容器尺寸变化通过 `resize` 通知 PTY。
5. `clear` 只清理服务端最近输出缓存，不杀 shell。
6. `close` 终止 shell，并广播 `status` 与 `closed`。

### 删除 terminal

`DELETE /v1/sessions/:sessionId/terminals/:terminalId`

行为：

1. 终止 shell process。
2. 释放 session 和 terminal 的绑定关系。
3. 已关闭的 terminal 可以幂等处理。

## Web 展示规则

- 底部 `终端 / 控制台 / 输出` dock 默认展示 compact terminal。
- 用户从工具总览打开终端时，右侧标签栏新增或聚焦 `终端` tab。
- `终端` tab 使用同一个 xterm buffer 和 WebSocket 状态。
- 关闭 `终端` tab 只退出放大视图，不关闭 shell。
- 点击终端面板内的“关闭终端”才会关闭 shell。

## 安全规则

1. terminal cwd 不能逃逸 workspace root。
2. terminal process 与 provider process 分离，避免 AI turn 和用户 shell 互相抢占生命周期。
3. terminal 输出只保留最近缓存，默认不持久化到 `.agent-state`。
4. WebSocket URL 可以追加 runtime access token；当前本地开发仍兼容 `authMode=none`。

## 后续方向

- 多 terminal tab。
- terminal buffer 序列化恢复。
- 终端内搜索。
- 常用脚本快捷入口。
- AI 读取 terminal 最近输出摘要，但不直接接管用户 shell。

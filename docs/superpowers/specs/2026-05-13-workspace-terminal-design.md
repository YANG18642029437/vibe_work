# Workspace Terminal 设计

日期：2026-05-13  
状态：设计草案，待确认实施计划  
关联模块：`apps/web`、`apps/agent-dialog`、`apps/control-plane`

关联上级设计：

- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`：Workspace 工具体系总览设计。

---

## 1. 背景

Workspace 工具体系已经把 `终端` 定位为开发工具之一：用户需要在 sandbox 内验证项目、安装依赖、查看日志、运行脚本；AI 也需要稳定地理解“用户正在 terminal 里做什么”。如果只把命令执行结果继续塞进 Agent Dialog，对用户来说缺少一个稳定的工作台工具入口，也无法承载长期运行进程、交互式输入和终端尺寸变化。

因此需要为 `terminal` 工具拆出独立设计：前端提供真实终端体验，后端在 `agent-dialog` 内创建和管理 sandbox shell process，control-plane 继续只负责 sandbox 生命周期和 runtime access，不代理 terminal 流。

## 2. 总目标

第一版目标是做一个真正可交互的 sandbox terminal，而不是简单命令执行面板：

1. 工作区底部保留常驻 `终端 / 控制台 / 输出` 面板，`终端` 是真实 terminal 的主入口。
2. 用户点击工具总览里的 `终端` 后打开 `TerminalTab`，它只是把底部终端放大展示，不创建第二个终端实例。
3. `TerminalTab` 和底部终端共享同一个 terminal session、WebSocket 连接状态和 xterm buffer，默认工作目录为 workspace root。
4. Web 端使用成熟 terminal emulator 渲染输出。
5. WebSocket 双向传输输入、输出和 resize 事件。
6. 支持输入命令、`Ctrl+C`、清屏、关闭并重新打开 terminal。
7. terminal process 与 Agent Dialog provider process 分离，避免互相抢占状态。
8. terminal API 受 runtime token 保护。
9. 输出有滚动缓存和限高策略，避免大日志拖垮浏览器。

## 3. 非目标

第一版不做以下能力：

1. 多终端。
2. terminal buffer 持久化恢复。
3. 命令历史持久化。
4. 终端内搜索。
5. `tmux` 会话恢复。
6. AI 自动接管 terminal。
7. 复杂权限策略和团队审批。
8. 文件拖拽上传。
9. 移动端完整交互式 terminal 体验。

这些能力作为后续优化方向记录，不进入第一版实现范围。

## 4. 技术选型

推荐采用：

```text
Web: @xterm/xterm + @xterm/addon-fit + @xterm/addon-web-links
Agent Dialog: node-pty
Transport: WebSocket
```

### 4.1 Web 端

| 依赖 | 用途 |
|---|---|
| `@xterm/xterm` | Web terminal emulator，负责终端渲染、输入和 ANSI 控制序列处理。 |
| `@xterm/addon-fit` | 根据 tab 容器宽高自动计算 cols / rows，并触发 terminal resize。 |
| `@xterm/addon-web-links` | 将输出中的 URL 自动识别为可点击链接。 |

后续可选：

| 依赖 | 用途 |
|---|---|
| `@xterm/addon-search` | 终端内搜索。 |
| `@xterm/addon-serialize` | 保存和恢复 terminal buffer。 |

### 4.2 Agent Dialog 端

使用 `node-pty` 在 sandbox 内创建真实 PTY：

1. shell 默认使用 `process.env.SHELL`，缺失时回退到 `/bin/bash` 或 `/bin/sh`。
2. `cwd` 默认为 workspace root。
3. 每个 terminal session 拥有独立 PTY process。
4. PTY stdout / stderr 统一作为 terminal data frame 返回给 Web。
5. Web 输入通过 WebSocket 写入 PTY stdin。
6. Web resize 通过 WebSocket 调用 `pty.resize(cols, rows)`。

## 5. 模块边界

| 模块 | 职责 |
|---|---|
| `apps/web` | 底部终端面板、放大 terminal tab、xterm.js 生命周期、输入输出渲染、resize、连接状态、清屏和关闭按钮。 |
| `apps/agent-dialog` | terminal session API、WebSocket 鉴权、PTY 创建、输入写入、输出流、resize、终止和资源回收。 |
| `apps/control-plane` | 提供 sandbox endpoint 和 runtime token；不代理 terminal WebSocket，不读取命令或输出。 |

边界原则：

1. terminal 是 workspace 工具，不是 Agent Dialog provider 的内部 tool call。
2. terminal process 与 Codex / Claude provider process 分离。
3. control-plane 不增加 terminal 代理能力，避免扩大控制面职责。
4. terminal 的 workspace 路径解析、runtime token、ignore policy 应复用已有跨工具底座。

## 6. Tab 与入口设计

新增或稳定共享 terminal 视图模型。底部终端和放大 tab 指向同一个 `terminalId`：

```ts
interface WorkspaceTerminalState {
  terminalId?: string;
  cwd?: string;
  mode: "bottom" | "expanded";
}

interface TerminalTab {
  type: "terminal";
  id: "terminal";
  title: "终端";
  terminalId?: string; // 与底部终端共享，不代表新建 terminal process
}
```

第一版规则：

1. 底部工具栏里的 `终端` 是主入口，首次激活时创建 terminal session。
2. 点击工具总览 `终端` 卡片后打开或聚焦单例 terminal tab，并把底部终端放大到主工作区。
3. 放大 tab 不重新创建 terminal session，也不复制 xterm buffer；它复用底部终端的会话状态。
4. tab 关闭只退出放大视图，terminal process 继续由底部终端持有。
5. 用户在底部终端或放大 tab 中点击“关闭终端”时，才向 agent-dialog 请求关闭 terminal session。
6. 如果 WebSocket 断开但 terminal session 未关闭，底部终端和放大 tab 都展示同一个重连状态。
7. 第一版只维护一个 terminal session，不提供多 terminal tab。

## 7. Web UI 设计

底部终端维持现有 `终端 / 控制台 / 输出` 区域结构；放大 `TerminalTab` 是同一终端的 expanded view，分为顶部状态栏和主体 terminal：

```text
┌────────────────────────────────────────────┐
│ cwd /workspace/projects/<projectId>        │
│ 状态 connected/running/exited · exit code  │
│ [清屏] [重连] [关闭]                       │
├────────────────────────────────────────────┤
│ xterm.js terminal                          │
│                                            │
│ $ pnpm dev                                 │
│ ...                                        │
└────────────────────────────────────────────┘
```

需要展示：

1. 当前 `cwd`。
2. terminal 连接状态：`connecting`、`connected`、`reconnecting`、`closed`、`exited`、`failed`。
3. 进程状态：`running`、`exited`、`killed`。
4. 退出码和退出信号。
5. 最近错误。

交互：

1. 输入直接写入 PTY。
2. `Ctrl+C` 由 xterm.js 捕获并写入 PTY。
3. 清屏只清 Web buffer，不杀进程。
4. 关闭放大 tab 只收起 expanded view，不终止 PTY process。
5. 关闭 terminal 会终止 PTY process，并让底部终端与放大 tab 同步进入 closed 状态。
6. resize 时用 `@xterm/addon-fit` 计算 cols / rows 并通知 agent-dialog；底部和 expanded view 切换时也需要重新 fit。

## 8. Agent Dialog API 设计

### 8.1 创建 terminal session

```http
POST /v1/sessions/{sessionId}/terminals
Authorization: Bearer <runtimeAccessToken>
Content-Type: application/json
```

请求：

```json
{
  "cwd": "/workspace/projects/project_xxx",
  "cols": 120,
  "rows": 32,
  "shell": "default"
}
```

响应：

```json
{
  "terminalId": "term_01H...",
  "cwd": "/workspace/projects/project_xxx",
  "status": "running",
  "webSocketUrl": "/v1/sessions/{sessionId}/terminals/{terminalId}/ws"
}
```

说明：

1. `cwd` 为空时默认 workspace root。
2. `cwd` 必须先经过 workspace path resolve。
3. 第一版不允许指定任意 shell 参数，只允许 `default`。

### 8.2 WebSocket

```http
GET /v1/sessions/{sessionId}/terminals/{terminalId}/ws
Authorization: Bearer <runtimeAccessToken>
```

客户端到服务端：

```ts
type TerminalClientFrame =
  | { type: "input"; data: string }
  | { type: "resize"; cols: number; rows: number }
  | { type: "clear" }
  | { type: "close" };
```

服务端到客户端：

```ts
type TerminalServerFrame =
  | { type: "ready"; terminalId: string; cwd: string; cols: number; rows: number }
  | { type: "data"; data: string }
  | { type: "status"; status: "running" | "exited" | "killed"; exitCode?: number; signal?: string }
  | { type: "error"; message: string }
  | { type: "closed" };
```

第一版不要求二进制 frame，使用 JSON frame 即可。若后续输出吞吐成为瓶颈，再评估 data frame 二进制化。

### 8.3 关闭 terminal session

```http
DELETE /v1/sessions/{sessionId}/terminals/{terminalId}
Authorization: Bearer <runtimeAccessToken>
```

行为：

1. 向 PTY process 发送终止信号。
2. 释放 terminal session 记录。
3. 如果 process 已退出，返回幂等成功。

## 9. 进程生命周期

第一版 terminal session 生命周期：

```text
created -> running -> exited
                 └-> killed
                 └-> failed
```

规则：

1. Web 创建 terminal session 后，agent-dialog 立即启动 PTY。
2. WebSocket 断开不立即杀进程，保留短时间重连窗口。
3. 超过重连窗口仍无连接时，第一版可以直接终止 PTY。
4. 用户主动关闭 tab 时，Web 调用 DELETE 关闭 PTY。
5. agent-dialog 进程退出时，terminal sessions 全部随之释放。

建议默认值：

| 配置 | 默认值 | 含义 |
|---|---:|---|
| `TERMINAL_RECONNECT_GRACE_MS` | `30000` | WebSocket 断开后的重连窗口。 |
| `TERMINAL_MAX_OUTPUT_BUFFER_BYTES` | `1048576` | 单 terminal 最近输出缓存上限。 |
| `TERMINAL_MAX_SESSIONS_PER_AGENT_SESSION` | `1` | 第一版限制单 session 一个 terminal。 |

## 10. 鉴权与安全

1. 所有 terminal HTTP / WebSocket API 必须校验 runtime token。
2. terminal session 必须绑定 `agentDialogSessionId`，不能跨 session 访问。
3. 默认 cwd 必须是 workspace root。
4. 创建时传入 cwd 必须经过路径归一化和越界检查。
5. 第一版允许用户在 shell 内 `cd` 到 sandbox 其他可访问目录，因为 terminal 是交互式 shell。
6. Web 不保存 terminal 输入和输出到长期存储。
7. terminal 不回显 secret 管理内容；如果用户自己在 shell 输出 secret，系统不做内容审查。

后续如果接入更细权限，可以复用已有 permission mode 语义，但第一版只做 runtime token 鉴权。

## 11. 输出控制

终端输出需要避免拖垮 Web：

1. Web 端使用 xterm.js scrollback 限制。
2. agent-dialog 端保留最近 N bytes ring buffer，用于短暂重连。
3. WebSocket 输出按 chunk 推送，不做无限内存累积。
4. 如果输出速率过高，agent-dialog 可以合并小 chunk 后再发送。
5. 如果 terminal process 退出，保留最后状态和退出码。

第一版 Web 建议：

```ts
scrollback: 5000
convertEol: true
fontFamily: "Geist Mono, monospace"
```

## 12. 错误处理

| 场景 | Web 展示 | 后端行为 |
|---|---|---|
| runtime token 失效 | “终端鉴权失败，请刷新 session” | 拒绝创建或连接。 |
| shell 启动失败 | “shell 启动失败” + 错误摘要 | 返回 `failed`。 |
| WebSocket 断开 | “连接断开，正在重连” | 进入 grace window。 |
| PTY 已退出 | 展示 exit code | 关闭输入。 |
| resize 失败 | 保留当前尺寸，提示轻量错误 | 不杀进程。 |
| 输出过大 | 保留最近输出，提示已截断 | ring buffer 淘汰旧内容。 |

## 13. 第一版验收

功能验收：

1. 点击工具总览里的 `终端` 能打开 `TerminalTab`。
2. terminal 默认位于 workspace root。
3. 输入 `pwd` 能输出 workspace path。
4. 输入 `ls` 能看到 workspace 文件。
5. 输入 `Ctrl+C` 能中断当前前台命令。
6. 点击清屏只清空 UI，不关闭 shell。
7. 调整右侧工作区宽度后，terminal cols / rows 能同步变化。
8. 关闭 terminal tab 后，PTY process 被释放。
9. runtime token 缺失或错误时不能连接 terminal。

边界验收：

1. terminal 打开期间，Agent Dialog 聊天仍可正常使用。
2. terminal process 不占用 provider process queue。
3. control-plane 不新增 terminal 代理接口。
4. fake runtime 和 OpenSandbox runtime 的工具入口一致；若 fake runtime 不支持 PTY，Web 展示 disabled 状态。

## 14. 后续优化方向

### 14.1 多终端

支持一个 workspace 同时打开多个 terminal session：

```text
terminal 1: pnpm dev
terminal 2: pnpm test --watch
terminal 3: git / shell 操作
```

需要记录：

```ts
interface TerminalSessionSummary {
  terminalId: string;
  title: string;
  cwd: string;
  status: "running" | "exited" | "killed" | "failed";
  createdAt: string;
  lastActiveAt: string;
}
```

### 14.2 重连和输出恢复

后续可引入：

1. `@xterm/addon-serialize`。
2. terminal ring buffer。
3. 最近 N KB 输出恢复。
4. WebSocket reconnect backoff。

目标是刷新页面后能恢复最近输出，而不是只显示空 terminal。

### 14.3 搜索和复制体验

接入 `@xterm/addon-search`，支持：

1. 终端内搜索。
2. 复制选中内容。
3. 下载当前输出日志。
4. 清空当前 buffer。

### 14.4 常用脚本快捷运行

基于 workspace 文件识别常用命令：

1. `package.json scripts`。
2. `Makefile`。
3. `pnpm-lock.yaml` / `package-lock.json`。
4. `pom.xml`。
5. `docker-compose.yml`。

UI 上可以在 terminal tab 顶部提供轻量命令菜单，例如 `pnpm dev`、`pnpm test`、`pnpm build`。

### 14.5 AI 与终端协作

后续可以让 AI 更自然地辅助 terminal，但第一版不做自动接管：

1. AI 推荐命令，用户点击执行。
2. AI 读取 terminal 最近输出作为上下文。
3. AI 解释失败日志。
4. AI 基于 terminal 输出生成下一步修复建议。

关键边界：terminal 第一版是用户工具，不是 AI 隐式执行通道。

### 14.6 权限与安全

后续可以细分：

| 模式 | 含义 |
|---|---|
| `readonly` | 只看输出，不允许输入。 |
| `interactive` | 允许输入普通命令。 |
| `danger` | 允许破坏性命令，由 permission mode 或审批约束。 |

### 14.7 资源保护

后续增加：

1. 输出速率限制。
2. 单 session 最大 buffer。
3. 空闲 terminal 自动标记。
4. 长时间无连接后回收。
5. 进程退出码和最后错误摘要。

### 14.8 移动端降级

移动端不追求完整 terminal 体验。可以只保留：

1. 只读输出。
2. 快捷命令按钮。
3. 简单输入框。

完整 xterm 交互优先服务桌面端。

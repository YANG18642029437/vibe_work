# vibe-work CLI Rust 迁移设计

## 背景

当前 `apps/local-connector` 是一个 Node.js MVP，只承担本机内网 HTTP relay。后续本机侧能力会继续扩展，例如用户登录、拉起本地 `agent-dialog`、诊断本机环境和管理本机配置。因此本机侧入口需要从单一 connector 项目收敛为长期 CLI。

## 目标

1. 新建 `apps/vibe-work-cli` Rust 项目，package/crate 使用 `vibe-work-cli`，编译出的命令名使用 `vibe-work`。
2. 当前只实现 `vibe-work local-intranet connect --websocket-url <url>`。
3. 保持现有 relay 协议不变：接收 `http_request` frame，在用户电脑执行 HTTP/HTTPS 请求，返回 `http_response` frame。
4. 更新 Skill、协议、README 和 Web 提示文案，不再让用户启动 `local-connector`。
5. 删除旧 `apps/local-connector`，避免两个本机 connector 入口并存。

## 非目标

1. 本次不实现用户系统、登录、token 存储或自动拉起 `agent-dialog`。
2. 本次不实现后台自启动、系统托盘、二进制安装器或自动更新。
3. 本次不改变 agent-dialog 的 local-intranet API 或 relay frame 格式。

## 命令形态

```bash
vibe-work local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```

本地开发时使用：

```bash
cargo run --manifest-path apps/vibe-work-cli/Cargo.toml -- \
  local-intranet connect \
  --websocket-url "ws://127.0.0.1:8787/v1/sessions/<sessionId>/local-intranet/connect?leaseToken=<token>"
```

## 架构

`apps/vibe-work-cli` 由三层组成：

1. `main.rs`：解析 `vibe-work` 子命令并初始化日志。
2. `local_intranet/connector.rs`：连接 agent-dialog WebSocket，处理 relay frame。
3. `local_intranet/http_runner.rs`：执行本机 HTTP/HTTPS 请求，限制响应体大小并返回 base64 body。

CLI 只主动出站连接 agent-dialog，不监听本机端口。HTTP 请求仍由 agent-dialog 的 allowlist 策略兜底；CLI 只执行 agent-dialog 已下发的单个请求，不扫描网段、不读取本机文件、不读取系统凭证。

## 测试

1. `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml` 覆盖 HTTP runner。
2. `cargo check --manifest-path apps/vibe-work-cli/Cargo.toml` 覆盖 Rust 类型检查。
3. 现有 agent-dialog local-intranet route 测试继续验证 relay API 的错误语义。

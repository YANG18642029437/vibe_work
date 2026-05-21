# vibe-work-cli

## Summary

Rust 本机 CLI，产物命令为 `vibe-work`。当前只提供本机内网访问 connector，后续可扩展用户登录、本机诊断和拉起 `agent-dialog` 等能力。

## Path

`apps/vibe-work-cli`

## Tech Stack

- Language: Rust
- Async Runtime: Tokio
- CLI: clap
- HTTP Client: reqwest
- WebSocket: tokio-tungstenite
- Test Runner: cargo test

## Responsibilities

- 提供 `vibe-work local-intranet connect` 命令。
- 主动出站连接 agent-dialog local-intranet WebSocket。
- 接收 `http_request` relay frame，在当前用户电脑网络环境中执行 HTTP/HTTPS 请求。
- 返回 `http_response` relay frame，响应体使用 base64，默认截断为 1 MiB。
- 不监听本机端口，不读取本机文件、环境变量、浏览器 cookie 或系统凭证。

## Entry Points

- `apps/vibe-work-cli/src/main.rs`
- `apps/vibe-work-cli/src/local_intranet/connector.rs`
- `apps/vibe-work-cli/src/local_intranet/http_runner.rs`

## Read Next

- 跨模块协议：`../../protocols/local-intranet.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run: `cargo run --manifest-path apps/vibe-work-cli/Cargo.toml -- local-intranet connect --websocket-url "<ws-url>"`
- Test: `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml`
- Typecheck: `cargo check --manifest-path apps/vibe-work-cli/Cargo.toml`

## Hard Rules

- 用户命令名固定为 `vibe-work`，不要重新暴露旧 connector 名称作为用户入口。
- 本机内网请求必须由 agent-dialog 先做 allowlist 校验，CLI 只执行已下发的单个请求。
- CLI 不保存 token、cookie、API key 或响应体全文日志。

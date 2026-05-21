# vibe-work-cli Architecture

## Overview

`vibe-work-cli` 是用户电脑侧常驻或临时执行的本机入口。当前能力是 local-intranet relay：agent-dialog 通过 WebSocket 下发单个 HTTP 请求，CLI 在用户电脑网络环境中执行后把响应摘要回传。

## Structure

```text
apps/vibe-work-cli/
  Cargo.toml
  src/main.rs
  src/local_intranet/
    connector.rs
    http_runner.rs
    mod.rs
```

## Boundaries

- `main.rs` 只负责命令解析和日志初始化。
- `connector.rs` 只负责 WebSocket frame 收发和错误响应转换。
- `http_runner.rs` 只负责 HTTP/HTTPS 请求执行、header 转换、timeout 和 body base64 编码。

## Dependencies

CLI 依赖 agent-dialog 的 local-intranet relay 协议，不依赖 control-plane。Web 和 AI 不直接调用 CLI；它们通过 agent-dialog 的 browser API 发起请求。

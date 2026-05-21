# vibe-work CLI Rust Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 Node.js `apps/local-connector` 迁移为 Rust `apps/vibe-work-cli`，并让用户命令收敛为 `vibe-work local-intranet connect`。

**Architecture:** 新 CLI 是独立 Rust app，当前只实现本机内网 relay。`main.rs` 负责命令解析，`local_intranet::connector` 负责 WebSocket，`local_intranet::http_runner` 负责 HTTP 请求执行。

**Tech Stack:** Rust 2024、clap、tokio、tokio-tungstenite、reqwest、serde、base64、tracing。

---

## File Structure

- Create: `apps/vibe-work-cli/Cargo.toml`
- Create: `apps/vibe-work-cli/src/main.rs`
- Create: `apps/vibe-work-cli/src/local_intranet/mod.rs`
- Create: `apps/vibe-work-cli/src/local_intranet/connector.rs`
- Create: `apps/vibe-work-cli/src/local_intranet/http_runner.rs`
- Delete: `apps/local-connector/`
- Modify: `README.md`
- Modify: `docs/protocols/local-intranet.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/MODULES.md`
- Modify: `skills/vibe-work-local-intranet/SKILL.md`
- Modify: `skills/vibe-work-local-intranet/agents/openai.yaml`
- Modify: `apps/web/src/components/local-intranet/local-intranet-panel.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`

## Tasks

### Task 1: Rust CLI Skeleton

- [ ] 创建 `apps/vibe-work-cli/Cargo.toml`，binary 名称设为 `vibe-work`。
- [ ] 创建 `src/main.rs`，实现 `vibe-work local-intranet connect --websocket-url <url>`。
- [ ] 运行 `cargo check --manifest-path apps/vibe-work-cli/Cargo.toml`。

### Task 2: HTTP Runner

- [ ] 实现 `local_intranet::http_runner::run_http_request`。
- [ ] 添加异步单测，用本地 HTTP server 返回 JSON。
- [ ] 运行 `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml http_runner`。

### Task 3: WebSocket Connector

- [ ] 实现 `local_intranet::connector::connect_local_intranet`。
- [ ] 接收 `http_request`，执行 HTTP 请求，发送 `http_response`。
- [ ] 运行 `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml`。

### Task 4: 文档与 UI 文案迁移

- [ ] 将用户文案从 `local-connector` 改为 `vibe-work CLI`。
- [ ] 将启动命令改为 `vibe-work local-intranet connect --websocket-url ...`。
- [ ] 更新 README、协议索引和模块清单。

### Task 5: 删除旧 Node 项目与验证

- [ ] 删除 `apps/local-connector/`。
- [ ] 运行 `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml`。
- [ ] 运行 `cargo check --manifest-path apps/vibe-work-cli/Cargo.toml`。
- [ ] 运行受影响的 Web 测试。
- [ ] 运行 `git diff --check`。

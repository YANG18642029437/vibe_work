# vibe-work CLI OSS 上传 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将本机可构建的 `vibe-work` CLI 二进制和跨平台安装脚本发布到阿里云 OSS，并记录 fake/dev 两套下载前缀。

**Architecture:** 发布脚本在本地构建 Rust CLI，按 `{prefix}/vibe-work-cli/{version}/{filename}` 上传二进制，同时生成并上传 `install.sh` 和 `install.ps1`；control-plane 仍只读取一个 `downloadBaseUrl`；Web 页面只展示 macOS/Linux 和 Windows 两个安装脚本命令。

**Tech Stack:** Bash、Cargo、Aliyun OSS REST API V1 signature、Kubernetes ConfigMap、Markdown docs。

---

## Tasks

- [x] 写设计文档，明确 fake/dev 前缀和 `downloadBaseUrl` 目录语义。
- [x] 新增 `deploy/cli/upload-vibe-work-cli-oss.sh`，支持构建、复制制品、签名上传和 dry-run。
- [x] 让发布脚本生成并上传 `install.sh` 和 `install.ps1`。
- [x] 让安装脚本把 CLI 安装目录写入用户 PATH 配置。
- [x] 让 Web 配置页只展示 macOS/Linux 与 Windows 两个安装入口。
- [x] 更新 `.env.control-plane.example`，记录 fake/dev baseurl 示例。
- [x] 更新 local-k8s GitOps ConfigMap，记录 dev 前缀的 CLI 下载目录。
- [x] 更新 `docs/protocols/local-intranet.md` 和 `README.md` 索引。
- [x] 构建 `apps/vibe-work-cli` 当前平台 release 产物。
- [x] 使用 `deploy/local-k8s/.env.control-plane` 的 OSS 凭证分别上传 `fake` 和 `dev` 前缀。
- [x] 运行 `cargo test`、脚本 dry-run 和 `git diff --check`。

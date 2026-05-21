# 本机内网 CLI 下载 Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让内网穿透配置页展示由 control-plane 单个 `downloadBaseUrl` 生成的跨平台 `vibe-work` CLI 下载命令。

**Architecture:** control-plane 读取 `vibe-work.cli.download-base-url` 并生成固定平台 catalog；agent-dialog local-intranet state 拉取并透传；Web 根据 catalog 展示 macOS/Linux curl 命令和 Windows PowerShell 命令。Skill 仍只提供使用流程模板，不保存环境地址。

**Tech Stack:** Spring Boot configuration properties、Fastify/TypeScript、React、Vitest、JUnit MockMvc。

---

## Tasks

- [ ] 写 control-plane catalog 接口失败测试。
- [ ] 写 agent-dialog local-intranet state 透传失败测试。
- [ ] 写 Web 配置页下载命令失败测试。
- [ ] 实现 control-plane `downloadBaseUrl` 配置和固定平台 catalog。
- [ ] 实现 agent-dialog 拉取 catalog 并返回 `cliDownloads`。
- [ ] 实现 Web 下载命令展示。
- [ ] 清理 Skill guide 里的下载 URL 占位命令。
- [ ] 更新协议文档和 README 索引。
- [ ] 跑 targeted tests、typecheck 和 `git diff --check`。

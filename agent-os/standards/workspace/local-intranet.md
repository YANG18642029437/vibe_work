# Local Intranet

本机内网能力依赖 `vibe-work-local-intranet` Skill 和用户本机 `vibe-work` CLI。

- control-plane 不管理 connector、lease、allowlist、relay 或请求日志。
- agent-dialog 保存状态到 `.agent-state/local-intranet/`。
- vibe-work CLI 只主动出站连接 agent-dialog，不要求用户电脑开放入站端口。
- AI 不能直接 curl 用户内网目标；必须调用 agent-dialog local-intranet relay API。
- relay 前必须校验 Skill 安装、lease、allowlist、method、body size 和敏感 header。
- request log 只保存摘要，不保存完整请求体、响应体、cookie、token 或 API key。
- CLI 下载地址由 control-plane 配置 `VIBE_WORK_CLI_DOWNLOAD_BASE_URL` 生成，密钥不进入前端或仓库。

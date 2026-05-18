# Runbooks

## 作用

`docs/runbooks/` 记录本地运行、smoke 验收和排查步骤。README 保留简短入口，具体命令逐步沉淀到 runbook。

## 当前可执行 Runbook

| 文档 | 状态 | 用途 |
|---|---|---|
| `fake-local-dev.md` | 当前可执行 | 三服务 `.env` 拆分后的 fake 本地启动、`/runtime` smoke 和 runtime config 验收 |
| `local-k8s-aliyun-deploy.md` | 当前可执行 | 本地 K8s 正式化部署：Dagger 镜像、同仓库 GitOps、Argo CD、ACR/OSS、OpenSandbox all-in-one 和 smoke |
| `sandbox-preprod-deploy.md` | 当前可执行 | server01 K8s/OpenSandbox 准生产部署、agent-dialog 镜像构建推送和 smoke |
| `smoke-tests.md` | 当前可执行 | fake runtime、workbench runtime、OpenSandbox runtime 的 smoke 验收入口 |
| `permission-mode-smoke.md` | 当前可执行 | yepanywhere 权限模式对齐 smoke：mode 切换、SSE 同步、审批联动 |
| `workspace-observability-smoke.md` | 当前可执行 | workspace observability 专项 smoke：git status、changed files 和 Web 最近变更面板 |
| `session-metadata-smoke.md` | 当前可执行 | session metadata 专项 smoke：项目重启、sandbox 重建和最近会话恢复 |
| `process-queue-smoke.md` | 当前可执行 | process queue 专项 smoke：queued run 查询、取消、active run timeout 和 Web 队列面板 |
| `skill-center-smoke.md` | 当前可执行 | Skill Center 专项 smoke：catalog、agent-dialog 列表、安装解压、index 和系统提示词 |
| `workspace-preview-smoke.md` | 当前可执行 | 项目预览指导专项 smoke：Skill gating、Run Profile API、预览设置页和运行状态 |
| `workspace-file-management-smoke.md` | 当前可执行 | Workspace 文件管理专项 smoke：编辑、新建、上传、重命名、删除、复制路径和引用到对话 |

## 维护规则

- 每个 runbook 必须说明前置服务、命令、预期结果和常见失败点。
- 命令变化时，同步 README 中的短入口和对应 runbook。
- 高风险命令必须明确环境变量和副作用。

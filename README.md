# vibe_work

`vibe_work` 是一个本地实验项目，用于实现“Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 Agent Dialog + Codex/Claude coding agent”的最小可运行原型。

## 当前目标

当前主线重新设计为 Java 后台控制面 + OpenSandbox 容器管理 + 自研 Agent Dialog：

```text
React Web 工作台
  -> Java control-plane（`apps/control-plane`）
    -> OpenSandbox
      -> sandbox container
        -> agent-dialog
          -> Codex CLI / Codex app-server
          -> Claude Code / Claude Agent SDK
        -> /workspace
```

`agent-dialog` 参考 yepanywhere 的 provider、session、process、stream、approval 和 replay 思路，但由本项目自研，只实现容器内 Codex/Claude 通信所需的最小闭环。

## 参考方向

- Coze Runtime：云端 Agent 与容器 runtime-agent 分离。
- OpenSandbox：容器生命周期、命令、文件、端口和 Docker/K8s runtime 抽象。
- yepanywhere：Codex/Claude provider、server-owned process、stream、approval 和 CLI session 复用思路。
- LinkWork：Workstation / Instance / Task，K8s 容器隔离，一岗位一镜像。
- Gas Town：任务账本、工作流、长期 crew 与临时 worker 的协作思路。

代码实现阶段若遇到 yepanywhere 已有成熟实现的同类能力，优先参照并复用 yepanywhere 的模块拆分、事件语义、状态命名和实现结构；需要裁剪时只裁剪与本项目 Java control-plane、OpenSandbox sandbox 和容器内 `agent-dialog` 边界不匹配的部分。

## 当前内容

- `docs/openspec/`：新增文档治理入口；`changes/` 记录新需求、新协议和较大改造的过程文档，`specs/` 逐步承接稳定能力事实和跨模块协议。
- `docs/superpowers/INDEX.md`：历史设计和历史实施计划索引；`docs/superpowers/specs/` 与 `docs/superpowers/plans/` 自 2026-05-22 起冻结为历史背景。
- `docs/runbooks/`：继续保留为运行、smoke 验收和排查入口。
- `AGENTS.md`：项目执行规则和维护边界。
- `docs/superpowers/specs/2026-05-06-java-opensandbox-agent-dialog-requirements-design.md`：Java + OpenSandbox + Agent Dialog 第一版需求设计。
- `docs/superpowers/specs/2026-05-06-control-plane-implementation-design.md`：`apps/control-plane` 具体实现设计。
- `docs/superpowers/specs/2026-05-06-agent-dialog-implementation-design.md`：参考 yepanywhere `study_example`、docs 和源码的 `apps/agent-dialog` 具体实现设计。
- `docs/superpowers/specs/2026-05-06-web-react-shadcn-implementation-design.md`：React + shadcn/ui 的 `apps/web` 具体实现设计。
- `docs/superpowers/specs/2026-05-08-yepanywhere-hard-cut-design.md`：一次性硬切到 yepanywhere 语义的联动设计（agent-dialog + web + control-plane）。
- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`：yepanywhere 硬切后的工作台闭环设计（agent-dialog 文件、预览、恢复、approval、runtime token）。
- `docs/superpowers/specs/2026-05-09-agent-dialog-web-yepanywhere-message-block-backfill-design.md`：按 yepanywhere 补齐消息块数据链路的改造设计（thinking/tool/status/queue 全链路）。
- `docs/superpowers/specs/2026-05-10-control-plane-opensandbox-single-mode-design.md`：control-plane OpenSandbox 单模式设计，将真实运行态收敛为 `openSandbox`。
- `docs/superpowers/specs/2026-05-10-opensandbox-workspace-persistence-design.md`：OpenSandbox workspace 持久化设计，基于 OpenSandbox `pvc` volume 抽象。
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`：Agent Runtime 轻量能力对齐设计，按 yepanywhere 风格统一 provider、session、process 三层运行时事实展示。
- `docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`：yepanywhere 权限模式对齐设计，统一 4 种 mode、process 状态、SSE 同步与审批联动。
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`：agent-dialog 接入 CLIProxy 网关设计，统一 `codex/deepseek/kimi` 模型入口与运行时模型目录。
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`：agent-dialog 对齐 yepanywhere 的 5 个能力方向路线设计，限定 provider catalog、附件、workspace 观测、session 元数据和进程治理的实施顺序。
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`：agent-dialog provider catalog 设计，定义 provider 状态、模型目录和运行期 capability API。
- `docs/superpowers/specs/2026-05-11-agent-dialog-upload-attachments-design.md`：agent-dialog upload / attachments 设计，定义 session 级上传、`UploadedFile` 协议、`.agent-state/uploads` 落盘和 provider 路径引用策略。
- `docs/superpowers/specs/2026-05-11-agent-dialog-workspace-observability-design.md`：agent-dialog workspace observability 设计，定义 git status、changed files、`file_changed` 事件和 Web 变更面板。
- `docs/superpowers/specs/2026-05-11-agent-dialog-session-index-metadata-design.md`：agent-dialog session index / metadata 设计，定义项目级会话索引、恢复策略、标题、收藏、归档和摘要字段。
- `docs/superpowers/specs/2026-05-11-agent-dialog-worker-process-governance-design.md`：agent-dialog worker / process governance 设计，定义 session 内 process queue、queued run 取消、active run timeout 和 Web 队列面板。
- `docs/superpowers/specs/2026-05-12-workspace-file-preview-optimization-design.md`：workspace 文件预览优化设计，定义源码高亮、Markdown 预览、PDF 和 Office 轻量只读预览的前后端边界。
- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`：workspace 工具体系总览设计，定义新标签页、开发工具、集成服务、托管分类，以及预览、编辑器、终端、版本控制、集成管理的总体能力边界。
- `docs/superpowers/specs/2026-05-12-workspace-version-control-design.md`：workspace 版本管理设计，定义 Git 自动初始化、`.agent-state` ignore、status、diff、log 和版本控制页边界。
- `docs/superpowers/specs/2026-05-13-workspace-terminal-design.md`：workspace 终端工具设计，定义 xterm.js + node-pty + WebSocket 的交互式 sandbox terminal、进程生命周期、鉴权、输出控制和后续优化方向。
- `docs/superpowers/specs/2026-05-13-sandbox-persistent-storage-key-design.md`：sandbox 持久化存储 Key 落库设计，定义 fake 本地路径和 OpenSandbox PVC/claim key 的数据库记录方式。
- `docs/superpowers/specs/2026-05-14-runtime-boundary-and-deploy-simplification-design.md`：Runtime 边界与部署简化设计，定义 control-plane 退出 agent session 管理、统一 sandbox runtime config、agent-dialog 回调、三服务 env 拆分和 fake/server01 准生产启动手册方向。
- `docs/superpowers/specs/2026-05-15-agent-dialog-skills-center-design.md`：Agent Dialog Skills Center 设计，定义 control-plane 官方 Skill 管理、对象存储制品、Skill 版本发布和 agent-dialog 下载更新协议。
- `docs/superpowers/specs/2026-05-15-workspace-preview-skill-and-settings-design.md`：项目预览指导 Skill 与预览设置页设计，定义 `vibe-work-workspace-preview` Skill、Run Profile 配置模型、三栏设置页和长期运行监管策略。
- `docs/superpowers/specs/2026-05-19-run-profile-open-and-ai-change-policy-design.md`：Run Profile 进入工作台与 AI 变更验证设计，定义 `自动重启` 和 `监听变更` 的轻量 MVP 语义。
- `docs/superpowers/specs/2026-05-19-workspace-git-governance-after-ai-run-design.md`：AI run 结束后的 Git 强制治理设计，定义 agent-dialog 自动排队 `$vibe-work-git-governance` 的边界。
- `docs/superpowers/specs/2026-05-20-agent-dialog-history-chunked-transcript-design.md`：Agent Dialog 历史记录 Chunk 化设计，定义 `.agent-state/history` 分片存储、分页 transcript API 和工作台按需加载策略。
- `docs/superpowers/specs/2026-05-20-workspace-editor-tool-tab-design.md`：工作台编辑器工具 tab 设计，定义新标签页编辑器入口的提示页行为。
- `docs/superpowers/specs/2026-05-20-agent-dialog-local-intranet-skill-design.md`：Agent Dialog 本机内网 Skill 与配置页设计，定义 `vibe-work-local-intranet`、新标签页 gating 和后续本机 CLI API 边界。
- `docs/superpowers/specs/2026-05-21-vibe-work-cli-rust-design.md`：vibe-work CLI Rust 迁移设计，定义 `apps/vibe-work-cli`、`vibe-work local-intranet connect` 和后续本机 CLI 扩展边界。
- `docs/superpowers/specs/2026-05-21-local-intranet-skill-guide-design.md`：本机内网 Skill 指引初始化设计，定义由 `vibe-work-local-intranet` 初始化 CLI 安装和使用指引。
- `docs/superpowers/specs/2026-05-21-local-intranet-cli-download-catalog-design.md`：本机内网 CLI 下载 Catalog 设计，定义 control-plane 单个 `downloadBaseUrl` 生成跨平台 CLI 下载地址。
- `docs/superpowers/specs/2026-05-21-vibe-work-cli-oss-upload-design.md`：vibe-work CLI OSS 上传设计，定义 fake/dev 前缀、对象路径和本地发布脚本边界。
- `docs/superpowers/specs/2026-05-16-codex-sandbox-network-listen-design.md`：Codex sandbox 网络与端口监听修复设计，定义 fake/local 与 OpenSandbox 下 `CODEX_SANDBOX_MODE` 的默认边界。
- `docs/superpowers/specs/2026-05-16-workbench-permission-files-preview-polish-design.md`：工作台权限、文件刷新与预览默认态修复设计，定义 Claude bypass、文件树刷新和多预览切换边界。
- `docs/superpowers/specs/2026-05-16-agent-dialog-model-switcher-design.md`：Agent Dialog 模型切换与展示设计，定义 Coze Code 风格底部模型按钮、结构化模型选项和下一条消息生效语义。
- `docs/superpowers/specs/2026-05-16-local-k8s-aliyun-deploy-design.md`：本地 K8s 正式化部署设计，定义阿里云 ACR 镜像、OSS 对象存储、OpenSandbox runtime 和本地 PVC 边界。
- `docs/superpowers/specs/2026-05-17-agent-dialog-image-optimization-design.md`：Agent Dialog 镜像优化设计，定义 runtime base 分层、ACR mirror、多阶段构建、按服务推送和节点预热策略。
- `docs/superpowers/specs/2026-05-17-deploy-shape-config-layout-design.md`：部署形态配置目录收敛设计，定义根目录 example 字典、`deploy/local-fake` 和 `deploy/local-k8s` 的配置与脚本边界。
- `docs/superpowers/specs/2026-05-17-server01-k8s-deploy-config-design.md`：server01-k8s 部署配置设计，定义 server01/test namespace 下复用 OpenSandbox、CLIProxyAPI、registry 和 middleware PostgreSQL 的配置边界。
- `docs/superpowers/specs/2026-05-17-zadig-api-first-build-deploy-design.md`：Zadig API-first 构建部署设计，定义通过 OpenAPI 触发 server01 构建加部署工作流、轮询状态和 dry-run 验证的边界。
- `docs/superpowers/specs/2026-05-18-local-k8s-dagger-argocd-gitops-design.md`：Local K8s Dagger + Argo CD GitOps 设计，定义同仓库 GitOps、Dagger 构建发布和本地 Argo CD 同步的第一阶段边界。
- `docs/superpowers/specs/2026-05-08-ai-project-docs-initialization-design.md`：AI 友好项目文档初始化设计。
- `docs/superpowers/specs/2026-05-10-ai-project-docs-self-evolution-design.md`：AI 项目文档自进化设计，划分导航、模块事实、协议、runbook、任务历史和研究参考。
- `docs/superpowers/plans/2026-05-07-vibe-work-mvp-execution-plan.md`：MVP 分阶段执行计划，每个阶段都包含用户可核验的环境、命令和验收点。
- `docs/superpowers/plans/2026-05-08-yepanywhere-hard-cut-execution-plan.md`：yepanywhere 语义硬切执行计划（A-F 关卡验收）。
- `docs/superpowers/plans/2026-05-08-post-yepanywhere-runtime-closure-execution-plan.md`：post-yepanywhere 工作台闭环执行计划，验收点嵌入各关卡，不单独拆验收清单文档。
- `docs/superpowers/plans/2026-05-08-ai-project-docs-initialization-plan.md`：AI 友好项目文档初始化实施计划。
- `docs/superpowers/plans/2026-05-10-sandbox-runtime-three-mode-unification-execution-plan.md`：sandbox 三模式统一抽象执行计划（mode 配置、共性契约、三模式网关、fake workspace 模拟、smoke 验收）。
- `docs/superpowers/plans/2026-05-10-control-plane-opensandbox-single-mode-plan.md`：control-plane OpenSandbox 单模式实施计划。
- `docs/superpowers/plans/2026-05-10-opensandbox-workspace-persistence-plan.md`：OpenSandbox workspace 持久化实施计划。
- `docs/superpowers/plans/2026-05-10-agent-runtime-capability-awareness-plan.md`：Agent Runtime 轻量能力对齐实施计划，按 provider、session、process 三层事实和 provider 文案收敛分阶段推进。
- `docs/superpowers/plans/2026-05-10-yepanywhere-permission-mode-alignment-plan.md`：yepanywhere 权限模式对齐实施计划，覆盖 mode 状态、接口、SSE、审批联动和三端回归。
- `docs/superpowers/plans/2026-05-11-agent-dialog-cliproxy-gateway-execution-plan.md`：agent-dialog 接入 CLIProxy 的执行计划，覆盖配置层、codex/claude 双协议接入、Web 模型目录与回滚策略。
- `docs/superpowers/plans/2026-05-11-agent-dialog-workspace-observability-plan.md`：agent-dialog workspace observability 实施计划，覆盖 git status、changed files、`file_changed` 和 Web 变更面板。
- `docs/superpowers/plans/2026-05-11-agent-dialog-session-index-metadata-plan.md`：agent-dialog session index / metadata 实施计划，覆盖 sandbox 重建恢复、metadata store、API、Web 最近会话和 smoke。
- `docs/superpowers/plans/2026-05-11-agent-dialog-worker-process-governance-plan.md`：agent-dialog worker / process governance 实施计划，覆盖 queue 状态模型、browser API、Web 队列面板和 smoke。
- `docs/superpowers/plans/2026-05-12-workspace-file-preview-optimization-plan.md`：workspace 文件预览优化实施计划，覆盖 agent-dialog preview/raw 协议、Web 文件 tab 渲染和 Office 轻量预览。
- `docs/superpowers/plans/2026-05-12-workspace-version-control-plan.md`：workspace 版本管理实施计划，覆盖 Git 初始化、remote 配置、加密凭证、sandbox Git API、diff2html 和 AI Git 任务入口。
- `docs/superpowers/plans/2026-05-13-workspace-terminal-plan.md`：workspace 终端工具实施计划，覆盖 xterm.js、node-pty、WebSocket、TerminalTab、进程生命周期和协议文档。
- `docs/superpowers/plans/2026-05-13-sandbox-persistent-storage-key-plan.md`：sandbox 持久化存储 Key 落库实施计划，覆盖 schema、gateway 返回值、binding 落库和 API 验收。
- `docs/superpowers/plans/2026-05-14-runtime-boundary-and-deploy-simplification-plan.md`：Runtime 边界与部署简化实施计划，覆盖 `/runtime` 启动接口、sandbox runtime config、agent-dialog 回调、LLM 网关注入边界、三服务 env 和 runbook。
- `docs/superpowers/plans/2026-05-15-agent-dialog-skills-center-plan.md`：Agent Dialog Skills Center 实施计划，覆盖 control-plane Skill 管理、Aliyun OSS 制品、agent-dialog 安装同步和 Web 技能列表。
- `docs/superpowers/plans/2026-05-15-workspace-preview-skill-and-settings-plan.md`：项目预览指导 Skill 与预览设置页实施计划，覆盖官方 Skill、Run Profile store/API、预览入口 gating、三栏设置页和基础监管。
- `docs/superpowers/plans/2026-05-19-run-profile-open-and-ai-change-policy-plan.md`：Run Profile 进入工作台与 AI 变更验证实施计划，覆盖策略纯函数、事件 run 归属和工作台接入。
- `docs/superpowers/plans/2026-05-19-workspace-git-governance-after-ai-run-plan.md`：AI run 结束后的 Git 强制治理实施计划，覆盖 DialogProcess 自动排队、协议和 Skill 更新。
- `docs/superpowers/plans/2026-05-20-agent-dialog-history-chunked-transcript-plan.md`：Agent Dialog 历史记录 Chunk 化实施计划，覆盖 chunk store、分页 transcript API、前端懒加载和协议更新。
- `docs/superpowers/plans/2026-05-20-workspace-editor-tool-tab-plan.md`：工作台编辑器工具 tab 实施计划，覆盖 RuntimePreviewPanel tab 和工作台接入。
- `docs/superpowers/plans/2026-05-21-agent-dialog-local-intranet-skill-plan.md`：Agent Dialog 本机内网 Skill 实施计划，覆盖 Skill、Web 配置页、agent-dialog API、WebSocket relay 和本机 connector MVP。
- `docs/superpowers/plans/2026-05-21-vibe-work-cli-rust-plan.md`：vibe-work CLI Rust 迁移实施计划，覆盖 Rust CLI、内网 relay、文案替换和旧 Node connector 下线。
- `docs/superpowers/plans/2026-05-21-local-intranet-skill-guide-plan.md`：本机内网 Skill 指引初始化实施计划，覆盖 Skill guide JSON、agent-dialog state 扩展和 Web 配置页展示。
- `docs/superpowers/plans/2026-05-21-local-intranet-cli-download-catalog-plan.md`：本机内网 CLI 下载 Catalog 实施计划，覆盖 control-plane 配置、agent-dialog 透传和 Web 下载命令展示。
- `docs/superpowers/plans/2026-05-21-vibe-work-cli-oss-upload-plan.md`：vibe-work CLI OSS 上传实施计划，覆盖发布脚本、fake/dev baseurl 记录和上传验证。
- `docs/superpowers/plans/2026-05-16-codex-sandbox-network-listen-plan.md`：Codex sandbox 网络与端口监听修复实施计划，覆盖默认 sandbox mode、fake/local 配置说明和回归验证。
- `docs/superpowers/plans/2026-05-16-workbench-permission-files-preview-polish-plan.md`：工作台权限、文件刷新与预览默认态修复实施计划。
- `docs/superpowers/plans/2026-05-16-agent-dialog-model-switcher-plan.md`：Agent Dialog 模型切换与展示实施计划，覆盖结构化模型目录、底部模型按钮、切换校验和协议文档更新。
- `docs/superpowers/plans/2026-05-16-local-k8s-aliyun-deploy-plan.md`：本地 K8s + 阿里云部署实施计划，覆盖网关模型透传、镜像构建推送、K8s manifests、OpenSandbox Helm、Secret、runbook 和 smoke。
- `docs/superpowers/plans/2026-05-17-deploy-shape-config-layout-plan.md`：部署形态配置目录收敛实施计划，覆盖 env、启动脚本、部署脚本、smoke 和文档引用迁移。
- `docs/superpowers/plans/2026-05-17-server01-k8s-deploy-config-plan.md`：server01-k8s 部署配置实施计划，覆盖 env、manifest、脚本和验证。
- `docs/superpowers/plans/2026-05-17-zadig-api-first-build-deploy-plan.md`：Zadig API-first 构建部署实施计划，覆盖 payload 生成、工作流触发、任务轮询、文档和验证。
- `docs/superpowers/plans/2026-05-19-local-k8s-dagger-argocd-gitops-plan.md`：Local K8s Dagger + Argo CD GitOps 实施计划，覆盖 Dagger 原生镜像构建、agent-dialog 三层镜像、同仓库 GitOps、Argo CD bootstrap 和本地 Secret 注入。
- `docs/superpowers/plans/2026-05-10-ai-project-docs-self-evolution-plan.md`：AI 项目文档自进化第一版落地计划。
- `docs/INDEX.md`：AI 友好项目文档总入口，说明当前事实边界和推荐阅读顺序。
- `docs/MODULES.md`：核心模块清单，记录模块职责、入口、命令和文档包。
- `docs/modules/`：核心模块文档包，目前覆盖 `control-plane`、`agent-dialog`、`web`。
- `docs/modules/agent-dialog/PROVIDER-INTEGRATION.md`：agent-dialog Provider 接入指南，记录 Codex、Claude 和后续 provider 接入清单、实现步骤和能力升级同步规则。
- `docs/openspec/specs/`：稳定能力规格和已迁移跨模块协议，当前包含 `AgentEvent` 和 session runtime。
- `docs/protocols/`：存量跨模块协议文档，覆盖 provider capability、附件上传、workspace observability、session metadata 和 process queue 等待迁移协议。
- `docs/protocols/provider-capability.md`：Provider Capability 协议，记录 `GET /v1/providers` 的 provider 状态、模型目录、能力字段和安全边界。
- `docs/protocols/upload-attachment.md`：Upload Attachment 协议，记录 session 级 multipart 上传、`UploadedFile`、消息附件引用和 provider 路径摘要。
- `docs/protocols/workspace-observability.md`：Workspace Observability 协议，记录 git status、changed files 和 `file_changed` payload。
- `docs/protocols/workspace-file-preview.md`：Workspace File Preview 协议，记录文件类型识别、preview/raw API、资源限制和只读预览边界。
- `docs/protocols/session-metadata.md`：Session Metadata 当前协议，记录 session index、metadata API、title/starred/archived 和 transcript 恢复关系。
- `docs/protocols/process-queue.md`：Process Queue 当前协议，记录 session 内 queue 状态、queued run 取消、active run timeout 和 `queue_changed` 事件。
- `docs/protocols/workspace-file-preview.md`：Workspace File Preview 当前协议，记录 preview/raw 文件预览、PDF/图片内嵌、表格摘要和二进制降级。
- `docs/protocols/workspace-version-control.md`：Workspace Version Control 当前协议，记录 `vibe-work-git-governance` Skill gating、remote 配置、Git ensure/status/diff/log 和 AI Git 任务边界。
- `docs/protocols/workspace-terminal.md`：Workspace Terminal 当前协议，记录底部终端、放大 terminal tab、PTY/WebSocket、输入输出和生命周期边界。
- `docs/protocols/skill-center.md`：Skill Center 当前协议，记录 control-plane Skill 管理、agent-dialog 安装、`.skills/index.yml` 和 runtime config 同步。
- `docs/protocols/workspace-preview.md`：项目预览指导当前协议，记录 `vibe-work-workspace-preview` Skill gating、Run Profile API、预览设置页和运行状态。
- `docs/protocols/local-intranet.md`：Local Intranet 当前协议，记录 `vibe-work-local-intranet` Skill gating、agent-dialog API、状态文件和 vibe-work CLI relay frame。
- `docs/runbooks/`：运行验收文档，覆盖 fake 本地调试、server01 准生产部署和 smoke tests。
- `docs/runbooks/fake-local-dev.md`：三服务 `.env` 拆分后的 fake 本地启动、`/runtime` smoke 和 runtime config 验收。
- `docs/runbooks/sandbox-preprod-deploy.md`：server01 K8s/OpenSandbox 准生产部署、agent-dialog 镜像构建推送和 smoke。
- `docs/runbooks/local-k8s-aliyun-deploy.md`：本地 K8s 正式化部署、阿里云 ACR/OSS、OpenSandbox all-in-one 和 smoke。
- `docs/runbooks/permission-mode-smoke.md`：权限模式专项 smoke（mode 切换、`mode-change` SSE、`approve_accept_edits` 联动）。
- `docs/runbooks/workspace-observability-smoke.md`：workspace observability 专项 smoke，覆盖 git status、changed files 和 Web 最近变更面板。
- `docs/runbooks/session-metadata-smoke.md`：session metadata 专项 smoke，覆盖项目重启、sandbox 重建和最近会话恢复。
- `docs/runbooks/process-queue-smoke.md`：process queue 专项 smoke，覆盖 queued run 查询、取消、active run timeout 和 Web 队列面板。
- `docs/runbooks/skill-center-smoke.md`：Skill Center 专项 smoke，覆盖 catalog、可用列表、安装解压、index 和系统提示词。
- `docs/runbooks/workspace-preview-smoke.md`：项目预览指导专项 smoke，覆盖 Skill gating、Run Profile API、预览设置页和运行状态。
- `docs/.ai/module-index.yaml`：机器可读模块索引，供 AI 快速定位模块路径、入口和命令。
- `docs/.ai/doc-index.yaml`：机器可读文档索引，供 AI 快速定位文档分类和入口。
- `docs/research/2026-05-08-yepanywhere-server-client-mapping.md`：yepanywhere 核心 server/client 逻辑到本项目 `agent-dialog/web` 的模块对位分析。
- `docs/summaries/2026-05-08-yepanywhere-hard-cut-phase-f-summary.md`：yepanywhere 语义硬切 F 关卡（回归与文档收口）阶段总结。
- `docs/handover/2026-05-08-yepanywhere-hard-cut-phase-f-handover.md`：yepanywhere 语义硬切 F 关卡交接说明、最终验收步骤与排查清单。
- `docs/summaries/2026-05-07-task-1-agent-dialog-fake-provider-summary.md`：Task 1 agent-dialog fake provider 阶段总结。
- `docs/handover/2026-05-07-task-1-agent-dialog-fake-provider-handover.md`：Task 1 agent-dialog fake provider 后续交接说明。
- `docs/summaries/2026-05-07-task-2-control-plane-fake-sandbox-summary.md`：Task 2 control-plane fake sandbox API 阶段总结。
- `docs/handover/2026-05-07-task-2-control-plane-fake-sandbox-handover.md`：Task 2 control-plane fake sandbox API 后续交接说明。
- `docs/summaries/2026-05-07-task-3-web-project-management-workspace-summary.md`：Task 3 Web 项目管理和三栏工作台阶段总结。
- `docs/handover/2026-05-07-task-3-web-project-management-workspace-handover.md`：Task 3 Web 项目管理和工作台后续交接说明。
- `docs/summaries/2026-05-07-task-4-single-browser-takeover-summary.md`：Task 4 单项目单浏览器接管和 SSE 浏览器联调总结。
- `docs/handover/2026-05-07-task-4-single-browser-takeover-handover.md`：Task 4 单项目单浏览器接管后续交接说明。
- `docs/summaries/2026-05-07-task-6-provider-real-chain-summary.md`：Task 6 Codex/Claude provider 最小真实链路阶段总结。
- `docs/handover/2026-05-07-task-6-provider-real-chain-handover.md`：Task 6 Codex/Claude provider 本地验收和后续交接说明。
- `docs/assets/web/2026-05-07-web-project-management-home-reference.png`：`apps/web` 第一版项目管理首页视觉参考图。
- `docs/assets/web/2026-05-07-web-project-workspace-reference.png`：`apps/web` 第一版三栏项目工作台视觉参考图。
- `dagger/`：Dagger TypeScript 模块，负责本地 K8s 三服务镜像构建、agent-dialog 分层镜像发布和 GitOps promotion dry-run。
- `apps/agent-dialog/`：容器内 Agent Dialog 服务（Codex app-server / Claude SDK / fake provider）。
- `apps/vibe-work-cli/`：Rust 本机 CLI，产物命令为 `vibe-work`；当前提供 `local-intranet connect`，通过 WebSocket 主动连接 agent-dialog，并在用户电脑内网执行 allowlist 内 HTTP/HTTPS 请求。
- `apps/control-plane/`：Java control-plane 第一版 fake sandbox API runtime。
- `apps/web/`：React + Vite + shadcn/ui 项目管理首页和项目工作台第一版。
- `deploy/local-fake/`：fake 本地调试配置、启动脚本和 smoke 脚本。
- `deploy/gitops/local-k8s/`：Argo CD 监听的本地 K8s GitOps manifest 和 Application 模板。
- `deploy/local-k8s/`：本地 K8s/OpenSandbox 平台辅助脚本、Secret 注入、Argo CD bootstrap、GitOps promotion 和 smoke 脚本。
- `deploy/server01-k8s/`：server01/test Kubernetes 部署配置、manifest、部署脚本和 smoke 脚本。
- `deploy/zadig/`：Zadig API-first 构建部署脚本，用于通过 OpenAPI 触发 `server01-build-deploy` 工作流并轮询任务状态。
- `docs/`：其他目录仅保留基础结构，等待后续设计、计划、总结和 handover 补充。

## 本地环境检查

第一阶段先提供本地环境检查脚本：

```bash
cp .env.control-plane.example deploy/local-fake/.env.control-plane
cp .env.agent-dialog.example deploy/local-fake/.env.agent-dialog
cp .env.web.example deploy/local-fake/.env.web
bash deploy/local-fake/check-env.sh
```

脚本会检查 `java`、`mvn`、`node` 和 `pnpm` 是否可用。启动命令统一通过 `deploy/local-fake/with-env.sh <service> ...` 加载 `deploy/local-fake/.env.<service>`，不再读取根 `.env`。

Java 控制面固定使用 JDK 21。本地默认优先使用：

```text
/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home
```

`VIBE_WORK_JAVA_HOME` 不写入 `.env.<service>`。如果当前 shell 没有配置 `VIBE_WORK_JAVA_HOME`，`deploy/local-fake/with-env.sh` 和 `deploy/local-fake/check-env.sh` 会在该路径存在时自动切换到 JDK 21，并覆盖当前 shell 里已有的 Java 17 `JAVA_HOME`。

`control-plane` 数据库表结构由 Flyway 管理。默认开启 Flyway（`CONTROL_PLANE_FLYWAY_ENABLED=true`），历史库接管场景默认允许忽略缺失的旧 migration 记录（`CONTROL_PLANE_FLYWAY_IGNORE_MIGRATION_PATTERNS=*:missing`）。

## 本地 fake runtime 验收

终端 A：

```bash
./deploy/local-fake/start-agent-dialog.sh
```

终端 B：

```bash
./deploy/local-fake/start-control-plane.sh
```

终端 C：

```bash
curl -s http://127.0.0.1:8080/healthz
curl -s -X POST http://127.0.0.1:8080/projects \
  -H 'content-type: application/json' \
  -d '{"name":"Todo App","description":"demo","provider":"codex"}'
```

创建项目只返回 `sandboxStatus=not_started`。进入项目工作台时再调用：

```bash
curl -s -X POST http://127.0.0.1:8080/projects/<projectId>/runtime \
  -H 'content-type: application/json' \
  -d '{"browserClientId":"browser_demo"}'
```

预期返回 `sandboxStatus=ready`、`agentDialogPublicBaseUrl=http://127.0.0.1:8787`、`runtimeAccess.authMode=none`。`POST /projects/{projectId}/session` 仅作为兼容接口保留，工作台新链路使用 `/runtime`。

## Web 本地验收

在 agent-dialog 和 control-plane 启动后，启动 Web：

```bash
./deploy/local-fake/start-web.sh
```

如果临时让 Web 连接宿主机本地 `agent-dialog` 来调试真实 Codex/Claude provider，而不是连接 OpenSandbox 容器内服务，Web 需要覆盖 workspace root：

```bash
VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects \
./deploy/local-fake/start-web.sh
```

该覆盖只用于本地 provider 调试；OpenSandbox 容器内正式 workspace 默认直接使用 `/workspace`。

`deploy/local-fake/start-web.sh` 默认会把 `VITE_AGENT_DIALOG_BASE_URL` 指向 `http://127.0.0.1:${AGENT_DIALOG_PORT:-8787}`，让项目创建弹窗在 session 创建前读取本地 `agent-dialog` 的 provider catalog。需要覆盖时可额外设置：

```bash
VITE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
```

未设置或 catalog 请求失败时，Web 保留静态 `Codex` / `Claude` provider 选项。

浏览器打开：

```text
http://127.0.0.1:5173
```

验收路径：

1. 在项目管理首页点击“新建项目”。
2. 填写项目名称和描述，选择 `Codex` 或 `Claude`。
3. 创建成功后，项目卡片应显示 `未启动`。
4. 点击“打开”进入项目工作台，Web 会先调用 `POST /projects/{projectId}/runtime`，再直接调用 `agent-dialog` 创建会话。
5. 工作台左栏连接 `agent-dialog` SSE，中栏展示 workspace 文件树，右栏展示 preview 状态和可打开 URL。
6. 在左栏输入消息，fake provider 会回传流式 assistant 消息。

Web 验证命令：

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
```

权限模式专项验收见：`docs/runbooks/permission-mode-smoke.md`。

## CLIProxy 网关接入（Codex + Claude）

`agent-dialog` 现在支持把 `codex` 与 `claude` provider 统一接到 CLIProxy 网关。
准生产中统一 LLM gateway 由 control-plane 创建 sandbox 时注入给 agent-dialog。用户侧只维护统一 gateway 配置：

```env
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=http://127.0.0.1:31317
VIBE_WORK_LLM_GATEWAY_API_KEY=<your-key>
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
VIBE_WORK_LLM_GATEWAY_MODELS_JSON=[{"id":"gpt-5.5","provider":"codex","runnerMode":"codex_app_server"},{"id":"deepseek-chat","provider":"codex","runnerMode":"codex_app_server"},{"id":"kimi-k2","provider":"codex","runnerMode":"codex_app_server"},{"id":"gpt-5.5","provider":"claude","runnerMode":"claude_sdk"}]
```

`OPENAI_*`、`ANTHROPIC_*` 和 `VIBE_WORK_ANTHROPIC_*` 是 provider 兼容层变量，由 agent-dialog 在容器内根据统一 gateway 配置派生，不建议手工维护。

fake sandbox 本地调试有一个例外：如果 `agent-dialog` 是通过 `./deploy/local-fake/start-agent-dialog.sh` 在本机单独启动，并且项目选择 `codex` / `claude` 真实 provider，则需要把 `VIBE_WORK_LLM_GATEWAY_*` 同步写入 `deploy/local-fake/.env.agent-dialog`。准生产/OpenSandbox 模式不需要这么做，因为 control-plane 会在创建 sandbox 时注入这些变量。

更多启动和部署步骤见：

- `docs/runbooks/fake-local-dev.md`
- `docs/runbooks/sandbox-preprod-deploy.md`

说明：

1. 本地启动 `agent-dialog` 必须使用 `./deploy/local-fake/start-agent-dialog.sh` 或 `bash ./deploy/local-fake/with-env.sh agent-dialog pnpm --dir apps/agent-dialog dev`，否则 `deploy/local-fake/.env.agent-dialog` 不会加载。
2. `codex` provider 使用 OpenAI-compatible 网关路径。
3. `claude` provider 使用 Claude-compatible `/v1/messages` 路径。
4. Claude 通道不强制 `claude-*` 模型名，只要网关模型映射已配置即可。
5. 模型选择器优先使用 runtime 下发的 `availableModels`。

CLIProxy smoke 最小路径：

1. 创建 `codex` 项目，模型切换到 `gpt-5.5` 并发送消息。
2. 切换到 `deepseek-chat`、`kimi-k2` 验证返回（前提是网关已配置路由）。
3. 创建 `claude` 项目，模型切换到 `gpt-5.5` 并发送消息。
4. 在“修改前先询问”模式触发写文件操作，验证审批卡“允许/拒绝/批准并改为自动编辑”。

## 项目会话链路 smoke（创建->发送->重连->接管）

在 `agent-dialog` + `control-plane` 可访问时执行：

```bash
bash ./deploy/local-fake/smoke-session-runtime.sh
```

可选参数：

```bash
CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080 \
PROVIDER=codex \
TIMEOUT_SECONDS=40 \
REQUIRE_SUCCESSFUL_ASSISTANT=false \
bash ./deploy/local-fake/smoke-session-runtime.sh
```

该脚本会自动验证：

1. 创建项目与兼容 session（历史 smoke，工作台主链路已切到 `/runtime`）。
2. browser A 建立 SSE 并发送消息。
3. 用 `Last-Event-ID` 做断线重连与 replay 验证。
4. browser B 打开同项目后触发 `browser.takeover`。
5. browser B 接管后继续发送消息可用。

## 工作台闭环 smoke（files/preview/approval/transcript/restore）

在 `agent-dialog` + `control-plane` 可访问时执行：

```bash
bash ./deploy/local-fake/smoke-workbench-runtime.sh
```

可选参数：

```bash
CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080 \
PROVIDER=codex \
WORKSPACE_FIXTURE=/tmp/vibe-work-smoke-workspace \
REQUIRE_PREVIEW_READY=false \
REQUIRE_RUNTIME_TOKEN=false \
bash ./deploy/local-fake/smoke-workbench-runtime.sh
```

该脚本会按顺序校验：

1. 创建项目并通过兼容 session 接口启动 runtime。
2. 通过 `agent-dialog` 读取 workspace 文件树与文件内容。
3. 拉取 `control-plane` preview descriptor。
4. 建立 SSE，发送 `/approve-demo`，并在事件存在时调用 approval resolve。
5. 拉取 transcript，并再次通过兼容 `POST /projects/{projectId}/session` 验证 session restore（同一 `agentDialogSessionId`）。

说明：当前 `codex/claude` provider 路径下未强制产出 `/approve-demo` 的 `approval.requested`，脚本默认会给出 WARN 并继续；若需要把 approval 作为强校验，可加 `REQUIRE_APPROVAL=true`。

## OpenSandbox 真实验收

本地 Docker runtime 的完整 agent-dialog smoke 使用 OpenSandbox official JVM SDK 创建 sandbox，并让 `agent-dialog` 在 OpenSandbox 已开放的 `8080` 端口启动。默认基础镜像仍是：

```text
sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2
```

发布包含 `agent-dialog` 的 OpenSandbox runtime 镜像：

```bash
dagger call publish-agent-dialog-base-images \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD

IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s \
  --source=. \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --tag="${IMAGE_TAG}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD \
  --services=agent-dialog
```

`publish-agent-dialog-base-images` 是低频步骤。若 OpenSandbox base mirror 已经存在，只需要重试或更新工具链层，可单独执行：

```bash
dagger call publish-agent-dialog-toolchain-image \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD
```

启动 OpenSandbox server 后，启动 control-plane：

```bash
VIBE_WORK_SANDBOX_MODE=openSandbox \
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081 \
OPEN_SANDBOX_USE_SERVER_PROXY=false \
AGENT_DIALOG_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog:${IMAGE_TAG}" \
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh \
OPEN_SANDBOX_CODEX_SANDBOX_MODE=danger-full-access \
OPEN_SANDBOX_WORKSPACE_PERSISTENCE_ENABLED=true \
OPEN_SANDBOX_WORKSPACE_VOLUME_CLAIM_PREFIX=vibe-work \
AGENT_DIALOG_PORT=8080 \
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

真实 OpenSandbox 模式默认开启 workspace 持久化。`OPEN_SANDBOX_WORKSPACE_VOLUME_CLAIM_PREFIX` 会和项目 ID 组合成 OpenSandbox `pvc.claimName`；Docker runtime 下对应 Docker named volume，Kubernetes runtime 下对应 PVC。默认 `workspacePath=/workspace`，`.agent-state` 位于 `/workspace/.agent-state`，会随 workspace 一起保留。

local-k8s GitOps 部署完成后执行 smoke：

```bash
./deploy/local-k8s/smoke.sh
```

预期 K8s pods ready，control-plane `/healthz` 和 Web 首页可访问。

说明：

1. 新模式开关优先使用 `VIBE_WORK_SANDBOX_MODE`（`fakeSandbox` / `openSandbox`）。旧值 `dockerOpenSandbox` / `kubernetesOpenSandbox` 暂作为兼容别名映射到 `openSandbox`。
2. `VIBE_WORK_FAKE_SANDBOX` 仅保留一版兼容；若新旧同时配置，以 `VIBE_WORK_SANDBOX_MODE` 为准。

## 当前状态

项目已完成 Task 0 本地环境脚本、Task 1 `agent-dialog` fake provider runtime、Task 2 `control-plane` fake sandbox API 闭环、Task 3 `apps/web` 项目管理首页和三栏工作台、Task 4 单项目单浏览器接管验收、Task 5 OpenSandbox official JVM SDK lifecycle + agent-dialog 派生镜像 smoke、Task 6 Codex/Claude provider 本地最小真实链路，以及 2026-05-08 yepanywhere 语义硬切 A-E + F 关卡收口（smoke 脚本、验收清单、排查清单）。下一步按 post-yepanywhere runtime closure 计划推进：稳定性清零 -> agent-dialog 文件系统 -> transcript/session 恢复 -> approval -> preview/runtime -> runtime token（后置）。

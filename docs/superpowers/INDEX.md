# 历史设计索引

> 本目录保存历史设计和历史实施计划。自 2026-05-22 起，`docs/superpowers/specs/` 和 `docs/superpowers/plans/` 冻结为历史背景，不再新增普通设计文档和实施计划。

## 当前事实入口

- 文档治理：`openspec/README.md`
- 新变更入口：`openspec/changes/README.md`
- 稳定能力规格：`openspec/specs/README.md`
- 模块事实：`docs/modules/`
- 运行验收：`docs/runbooks/`
- 存量协议：`docs/protocols/README.md`

读取历史文档时必须以源码、测试、`openspec/specs/`、`docs/modules/` 和 `docs/runbooks/` 交叉校验。

## 文档治理

当前事实：
- `openspec/README.md`
- `openspec/config.yaml`
- `openspec/changes/archive/2026-05-22-consolidate-docs-openspec-cli/proposal.md`
- `openspec/changes/archive/2026-05-22-consolidate-docs-openspec-cli/design.md`
- `openspec/changes/archive/2026-05-22-consolidate-docs-openspec-cli/tasks.md`

历史设计：
- `docs/superpowers/specs/2026-05-08-ai-project-docs-initialization-design.md`
- `docs/superpowers/plans/2026-05-08-ai-project-docs-initialization-plan.md`
- `docs/superpowers/specs/2026-05-10-ai-project-docs-self-evolution-design.md`
- `docs/superpowers/plans/2026-05-10-ai-project-docs-self-evolution-plan.md`

## MVP 与基础架构

当前事实：
- `README.md`
- `docs/MODULES.md`
- `docs/modules/control-plane/README.md`
- `docs/modules/agent-dialog/README.md`
- `docs/modules/web/README.md`

历史设计：
- `docs/superpowers/specs/2026-05-06-java-opensandbox-agent-dialog-requirements-design.md`
- `docs/superpowers/specs/2026-05-06-control-plane-implementation-design.md`
- `docs/superpowers/specs/2026-05-06-agent-dialog-implementation-design.md`
- `docs/superpowers/specs/2026-05-06-web-react-shadcn-implementation-design.md`
- `docs/superpowers/plans/2026-05-07-vibe-work-mvp-execution-plan.md`

## Yepanywhere 对齐与运行时闭环

当前事实：
- `docs/modules/agent-dialog/README.md`
- `docs/modules/web/README.md`
- `openspec/specs/session-runtime/spec.md`
- `openspec/specs/agent-event/spec.md`

历史设计：
- `docs/superpowers/specs/2026-05-08-yepanywhere-hard-cut-design.md`
- `docs/superpowers/plans/2026-05-08-yepanywhere-hard-cut-execution-plan.md`
- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`
- `docs/superpowers/plans/2026-05-08-post-yepanywhere-runtime-closure-execution-plan.md`
- `docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`
- `docs/superpowers/plans/2026-05-09-control-plane-web-yepanywhere-alignment-execution-plan.md`
- `docs/superpowers/specs/2026-05-09-agent-dialog-web-yepanywhere-message-block-backfill-design.md`

## OpenSandbox 与 sandbox runtime

当前事实：
- `docs/modules/control-plane/README.md`
- `docs/runbooks/fake-local-dev.md`
- `docs/runbooks/sandbox-preprod-deploy.md`

历史设计：
- `docs/superpowers/specs/2026-05-10-sandbox-runtime-three-mode-unification-design.md`
- `docs/superpowers/plans/2026-05-10-sandbox-runtime-three-mode-unification-execution-plan.md`
- `docs/superpowers/specs/2026-05-10-control-plane-opensandbox-single-mode-design.md`
- `docs/superpowers/plans/2026-05-10-control-plane-opensandbox-single-mode-plan.md`
- `docs/superpowers/specs/2026-05-10-opensandbox-workspace-persistence-design.md`
- `docs/superpowers/plans/2026-05-10-opensandbox-workspace-persistence-plan.md`
- `docs/superpowers/specs/2026-05-13-sandbox-persistent-storage-key-design.md`
- `docs/superpowers/plans/2026-05-13-sandbox-persistent-storage-key-plan.md`
- `docs/superpowers/specs/2026-05-16-codex-sandbox-network-listen-design.md`
- `docs/superpowers/plans/2026-05-16-codex-sandbox-network-listen-plan.md`

## Agent runtime、Provider 与模型

当前事实：
- `docs/modules/agent-dialog/README.md`
- `docs/modules/agent-dialog/PROVIDER-INTEGRATION.md`
- `openspec/specs/provider-capability/spec.md`
- `openspec/specs/session-runtime/spec.md`

历史设计：
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/superpowers/plans/2026-05-10-agent-runtime-capability-awareness-plan.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-cliproxy-gateway-execution-plan.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-provider-catalog-plan.md`
- `docs/superpowers/specs/2026-05-16-agent-dialog-model-switcher-design.md`
- `docs/superpowers/plans/2026-05-16-agent-dialog-model-switcher-plan.md`

## Session、事件、权限和队列

当前事实：
- `openspec/specs/agent-event/spec.md`
- `openspec/specs/session-runtime/spec.md`
- `docs/protocols/session-metadata.md`
- `docs/protocols/process-queue.md`
- `docs/runbooks/session-metadata-smoke.md`
- `docs/runbooks/process-queue-smoke.md`
- `docs/runbooks/permission-mode-smoke.md`

历史设计：
- `docs/superpowers/specs/2026-05-10-yepanywhere-permission-mode-alignment-design.md`
- `docs/superpowers/plans/2026-05-10-yepanywhere-permission-mode-alignment-plan.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-session-index-metadata-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-session-index-metadata-plan.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-worker-process-governance-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-worker-process-governance-plan.md`
- `docs/superpowers/specs/2026-05-20-agent-dialog-history-chunked-transcript-design.md`
- `docs/superpowers/plans/2026-05-20-agent-dialog-history-chunked-transcript-plan.md`

## Workspace 文件、预览、观测、版本控制和终端

当前事实：
- `openspec/specs/upload-attachment/spec.md`
- `docs/protocols/workspace-observability.md`
- `docs/protocols/workspace-file-preview.md`
- `docs/protocols/workspace-version-control.md`
- `docs/protocols/workspace-terminal.md`
- `docs/runbooks/workspace-file-management-smoke.md`
- `docs/runbooks/workspace-observability-smoke.md`

历史设计：
- `docs/superpowers/specs/2026-05-11-agent-dialog-upload-attachments-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-upload-attachments-plan.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-workspace-observability-design.md`
- `docs/superpowers/plans/2026-05-11-agent-dialog-workspace-observability-plan.md`
- `docs/superpowers/specs/2026-05-12-workspace-file-preview-optimization-design.md`
- `docs/superpowers/plans/2026-05-12-workspace-file-preview-optimization-plan.md`
- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`
- `docs/superpowers/specs/2026-05-12-workspace-version-control-design.md`
- `docs/superpowers/plans/2026-05-12-workspace-version-control-plan.md`
- `docs/superpowers/specs/2026-05-13-workspace-terminal-design.md`
- `docs/superpowers/plans/2026-05-13-workspace-terminal-plan.md`
- `docs/superpowers/specs/2026-05-16-workspace-file-management-design.md`
- `docs/superpowers/plans/2026-05-16-workspace-file-management-plan.md`
- `docs/superpowers/specs/2026-05-16-workbench-permission-files-preview-polish-design.md`
- `docs/superpowers/plans/2026-05-16-workbench-permission-files-preview-polish-plan.md`
- `docs/superpowers/specs/2026-05-19-workspace-git-governance-after-ai-run-design.md`
- `docs/superpowers/plans/2026-05-19-workspace-git-governance-after-ai-run-plan.md`
- `docs/superpowers/specs/2026-05-20-workspace-editor-tool-tab-design.md`
- `docs/superpowers/plans/2026-05-20-workspace-editor-tool-tab-plan.md`

## Workspace Preview 与 Run Profile

当前事实：
- `docs/protocols/workspace-preview.md`
- `docs/runbooks/workspace-preview-smoke.md`

历史设计：
- `docs/superpowers/specs/2026-05-15-workspace-preview-skill-and-settings-design.md`
- `docs/superpowers/plans/2026-05-15-workspace-preview-skill-and-settings-plan.md`
- `docs/superpowers/specs/2026-05-19-run-profile-open-and-ai-change-policy-design.md`
- `docs/superpowers/plans/2026-05-19-run-profile-open-and-ai-change-policy-plan.md`
- `docs/superpowers/specs/2026-05-19-workspace-preview-profile-editing-and-runtime-design.md`
- `docs/superpowers/plans/2026-05-19-workspace-preview-profile-editing-and-runtime-plan.md`

## Skill Center 与本机内网

当前事实：
- `docs/protocols/skill-center.md`
- `docs/protocols/local-intranet.md`
- `docs/modules/vibe-work-cli/README.md`
- `docs/runbooks/skill-center-smoke.md`

历史设计：
- `docs/superpowers/specs/2026-05-15-agent-dialog-skills-center-design.md`
- `docs/superpowers/plans/2026-05-15-agent-dialog-skills-center-plan.md`
- `docs/superpowers/specs/2026-05-20-agent-dialog-local-intranet-skill-design.md`
- `docs/superpowers/plans/2026-05-21-agent-dialog-local-intranet-skill-plan.md`
- `docs/superpowers/specs/2026-05-21-local-intranet-skill-guide-design.md`
- `docs/superpowers/plans/2026-05-21-local-intranet-skill-guide-plan.md`
- `docs/superpowers/specs/2026-05-21-local-intranet-cli-download-catalog-design.md`
- `docs/superpowers/plans/2026-05-21-local-intranet-cli-download-catalog-plan.md`
- `docs/superpowers/specs/2026-05-21-vibe-work-cli-rust-design.md`
- `docs/superpowers/plans/2026-05-21-vibe-work-cli-rust-plan.md`
- `docs/superpowers/specs/2026-05-21-vibe-work-cli-oss-upload-design.md`
- `docs/superpowers/plans/2026-05-21-vibe-work-cli-oss-upload-plan.md`

## 部署、镜像、GitOps 和 Zadig

当前事实：
- `docs/runbooks/local-k8s-aliyun-deploy.md`
- `docs/runbooks/sandbox-preprod-deploy.md`
- `docs/MODULES.md`

历史设计：
- `docs/superpowers/specs/2026-05-14-runtime-boundary-and-deploy-simplification-design.md`
- `docs/superpowers/plans/2026-05-14-runtime-boundary-and-deploy-simplification-plan.md`
- `docs/superpowers/specs/2026-05-16-local-k8s-aliyun-deploy-design.md`
- `docs/superpowers/plans/2026-05-16-local-k8s-aliyun-deploy-plan.md`
- `docs/superpowers/specs/2026-05-17-agent-dialog-image-optimization-design.md`
- `docs/superpowers/specs/2026-05-17-deploy-shape-config-layout-design.md`
- `docs/superpowers/plans/2026-05-17-deploy-shape-config-layout-plan.md`
- `docs/superpowers/specs/2026-05-17-server01-k8s-deploy-config-design.md`
- `docs/superpowers/plans/2026-05-17-server01-k8s-deploy-config-plan.md`
- `docs/superpowers/specs/2026-05-17-zadig-api-first-build-deploy-design.md`
- `docs/superpowers/plans/2026-05-17-zadig-api-first-build-deploy-plan.md`
- `docs/superpowers/specs/2026-05-18-local-k8s-dagger-argocd-gitops-design.md`
- `docs/superpowers/plans/2026-05-19-local-k8s-dagger-argocd-gitops-plan.md`

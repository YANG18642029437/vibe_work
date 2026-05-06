# AI 快速上下文

更新时间：2026-05-06
当前分支：`codex/redesign-implementation-plan-20260506`

本文用于让新会话、子智能体和自动化任务快速接手本分支。当前分支从最新 `main` 创建，目标不是搬回旧分支的大量实现，而是重新设计一个小而闭环的 Coze Code 风格 MVP 实施路线。

## 推荐读取顺序

1. `AGENTS.md`：项目硬规则、目录、提交推送和技术约束。
2. `docs/AI_CONTEXT.md`：当前文件。
3. `docs/superpowers/specs/2026-05-06-k8s-product-mvp-redesign-design.md`：本次重新设计的规格。
4. `docs/superpowers/plans/2026-05-06-k8s-product-mvp-redesign.md`：后续实现计划。
5. `docs/research/2026-04-28-coze-coding-workflow-summary.md`：Coze Coding 工作台体验参考。
6. `docs/superpowers/specs/2026-04-28-runtime-sandbox-design.md`：主干已有 K8s runtime sandbox 初版设计。

## 当前状态

`main` 当前只有项目说明、Coze 调研和初版 K8s runtime-agent 设计。旧分支 `codex/open-sandbox-replacement` 已经包含 Java control-plane、Web、pi-agent、agent-bridge、OpenSandbox 等大量代码与文档，但一次性扩张过快，不适合作为新的主线直接合并。

本分支采用重新设计后的路线：

```text
apps/web
  -> apps/control-plane-java
     -> Kubernetes API
        -> sandbox Pod
           -> apps/runtime-agent
           -> /workspace/projects/<projectId>
     -> PostgreSQL / MyBatis-Plus
  -> apps/pi-agent
```

第一阶段重新回到 K8s 原生 sandbox MVP，但不退回“纯 API demo”。每个实现阶段都必须同时保留用户可见路径：项目创建、任务/需求入口、文件与日志、预览入口和验证脚本。

## 设计结论

- 推荐路线是 Java control-plane + Go runtime-agent + React 工作台 + 独立 pi-agent 的分阶段闭环。
- 暂不把 OpenSandbox、agent-bridge、Codex/Claude provider 和去 task 模型作为第一阶段主线。
- `task` 在第一阶段保留为用户需求/执行记录，不作为底层 sandbox 通信协议。
- provider key 只能进入 `apps/pi-agent` 或本地 `.env`，前端和 Java 不直接持有 provider key。
- 涉及 sandbox 执行链路的代码阶段必须做 Docker 或 K8s 级验证。

## 当前分支新增文档

- `docs/superpowers/specs/2026-05-06-k8s-product-mvp-redesign-design.md`
- `docs/superpowers/plans/2026-05-06-k8s-product-mvp-redesign.md`
- `docs/domains/redesign-implementation-roadmap.md`
- `docs/summaries/2026-05-06-redesign-implementation-plan-summary.md`
- `docs/handover/2026-05-06-redesign-implementation-plan-handover.md`

## 工作区注意事项

创建本分支前工作区曾停留在 `codex/open-sandbox-replacement`，切回 `main` 后旧分支源码以未跟踪文件形式留在本地。不要批量 `git add apps/`。本分支当前只应提交重新设计相关文档和 `.gitignore` 安全忽略规则。

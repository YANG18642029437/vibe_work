# 治理与路线图

## 定位

本主题合并项目早期的交付治理、用户验收规则、Coze 风格路线图和用户产品范围文档。它回答三个问题：

1. Agent 怎么工作才算可交付。
2. 用户只做最终验收时，Agent 需要留下哪些证据。
3. `vibe_work` 为什么不能只停在底层 sandbox API，而要持续推进 Coze Code 风格前后端体验。

## 核心原则

- 每个功能阶段必须有设计、执行计划、总结、验证记录和 handover 留痕。
- 用户默认只做最终结果验收，主监督 Agent 需要自主拆解、实现、验证、提交和推送。
- 涉及 sandbox 执行链路的变更必须做 Docker 或 K8s 级验证；无法执行时要记录原因和替代验证。
- 项目目标是用户可操作的 Coze Code 风格闭环，而不是只实现 control-plane API。
- 新增长期文档前优先更新 `docs/AI_CONTEXT.md` 或本目录主题文档，避免继续碎片化。

## 产品路线

阶段路线按“底层可运行 -> 用户可操作 -> AI 对话化 -> 实时事件化 -> 部署闭环”推进：

1. K8s sandbox MVP：control-plane 创建 Pod，runtime-agent 在 Pod 内提供文件、命令和日志 API。
2. Project / Task 账本：用户操作不直接面对 sandbox，而是围绕项目和任务。
3. 前端工作台：项目创建、任务中心、文件、日志、预览和部署入口。
4. AI 入口：自然语言规划、执行、计划确认、项目级连续对话。
5. 运行反馈：结构化 conversation events、运行面板联动、SSE 增量推送。
6. pi-agent 独立化：AI provider、session、transcript、resource、tool、runtime 从 Java 中抽离。
7. 后续方向：真实部署回执、runtime stdout/stderr 细粒度流、sandbox workspace 持久化。

## 当前状态

- 交付治理规则已写入 `AGENTS.md`。
- 快速上下文入口为 `docs/AI_CONTEXT.md`。
- 活跃接手文档为 `docs/handover/2026-04-28-coze-mvp-active-context.md`。
- 历史阶段明细已归档，默认不再作为新会话首读材料。

## 归档来源

- `docs/archive/2026-04/summaries/2026-04-28-user-final-acceptance-governance-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-agent-supervision-governance.md`
- `docs/archive/2026-04/summaries/2026-04-28-agent-supervision-governance-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-coze-style-roadmap.md`
- `docs/archive/2026-04/summaries/2026-04-28-coze-style-roadmap-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-user-facing-product-scope.md`
- `docs/archive/2026-04/summaries/2026-04-28-user-facing-product-scope-summary.md`

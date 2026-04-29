# docs/domains

本目录是 `docs` 的长期主题入口，用来替代历史上按单个需求拆散的 `spec + plan + summary` 三件套。

推荐读取方式：

1. 新会话先读 `docs/AI_CONTEXT.md`。
2. 按任务选择本目录下 1 到 2 个主题文档。
3. 只有需要审计历史细节时，再读取 `docs/archive/2026-04/` 下的原始明细。

## 主题文档

- `governance-and-roadmap.md`：交付治理、最终验收规则、Coze 风格路线图和产品范围。
- `coze-code-research.md`：Coze Code / Coze Coding 体验调研与实现逻辑反推。
- `sandbox-runtime.md`：K8s sandbox、runtime-agent、命令执行、日志、文件与预览。
- `task-api-and-deployment.md`：Project / Task 账本、执行元数据、任务中心和部署生命周期。
- `ai-task-planning.md`：Task / Project 级 AI 规划、执行和计划确认链路。
- `project-conversation-workspace.md`：项目对话式工作台、事件流、运行面板联动和 SSE。
- `control-plane-java.md`：Java control-plane 迁移、多模块、配置、MyBatis 与 HTTP 工具。
- `pi-agent-architecture.md`：独立 pi-agent、pi-mono 对齐、session、transcript、tool/resource/runtime。
- `web-workbench.md`：Web 工作台基础、shadcn 优化、前后端拆分和前端结构规范。

## 归档说明

历史明细文档已归档到 `docs/archive/2026-04/`。归档文件保留原始设计、计划、总结与验证记录，用于追溯，不作为 AI 默认加载内容。
